import { randomBytes } from 'node:crypto';
import { fastifyCookie } from '@fastify/cookie';
import { type FastifyInstance, type FastifyReply, type FastifyRequest, fastify } from 'fastify';
import type { Account } from './accounts.ts';
import { CaptchaUnavailableError, type VerifyCaptcha } from './captcha.ts';
import type { Catalog } from './catalog.ts';
import { hashPassword, verifyPassword } from './password.ts';
import { type Session, type SessionStore, sessionLifetimeMs } from './sessions.ts';
import { type IssueTicket, TicketUnavailableError } from './tickets.ts';

/** What the routes run on, created in `main.ts` and replaced in tests. */
export interface AppDependencies {
  readonly accounts: readonly Account[];
  readonly catalog: Catalog;
  readonly sessions: SessionStore;
  readonly issueTicket: IssueTicket;
  /** Checks the captcha of a sign-in; without it the captcha is off. */
  readonly verifyCaptcha?: VerifyCaptcha | undefined;
  readonly secureCookie: boolean;
  readonly logger: boolean;
}

interface SignIn {
  readonly username: string;
  readonly password: string;
  readonly captchaToken?: string;
}

export const sessionCookie = 'demo_school_session';

const errorBody = {
  type: 'object',
  required: ['code', 'message'],
  properties: { code: { type: 'string' }, message: { type: 'string' } },
} as const;

const cookieHeaders = { type: 'object', properties: { cookie: { type: 'string' } } } as const;

const healthBody = { type: 'object', required: ['status'], properties: { status: { type: 'string' } } } as const;

const signInBody = {
  type: 'object',
  required: ['username', 'password'],
  additionalProperties: false,
  properties: {
    username: { type: 'string', minLength: 1, maxLength: 64 },
    password: { type: 'string', minLength: 1, maxLength: 256 },
    // The longest token that Turnstile gives.
    captchaToken: { type: 'string', minLength: 1, maxLength: 2048 },
  },
} as const;

const studentBody = {
  type: 'object',
  required: ['displayName'],
  properties: { displayName: { type: 'string' } },
} as const;

const ticketBody = {
  type: 'object',
  required: ['ticket', 'expiresAt'],
  properties: { ticket: { type: 'string' }, expiresAt: { type: 'string', format: 'date-time' } },
} as const;

const meetingBody = {
  type: 'object',
  required: ['day', 'firstPeriod', 'lastPeriod', 'room'],
  properties: {
    day: { type: 'integer', minimum: 2, maximum: 7 },
    firstPeriod: { type: 'integer' },
    lastPeriod: { type: 'integer' },
    room: { type: 'string' },
  },
} as const;

const catalogBody = {
  type: 'object',
  required: ['timeZone', 'credits', 'sections'],
  properties: {
    timeZone: { type: 'string' },
    credits: {
      type: 'object',
      required: ['min', 'max'],
      properties: { min: { type: 'integer' }, max: { type: 'integer' } },
    },
    sections: {
      type: 'array',
      items: {
        type: 'object',
        required: ['code', 'courseCode', 'credits', 'lecturer', 'tuition', 'meetings'],
        properties: {
          code: { type: 'string' },
          courseCode: { type: 'string' },
          credits: { type: 'integer' },
          lecturer: { type: 'string' },
          tuition: { type: 'integer' },
          meetings: { type: 'array', items: meetingBody },
        },
      },
    },
  },
} as const;

/** The server of the demo school: it signs its students in and hands the pages a Slot Gate ticket for them. */
export async function buildApp(dependencies: AppDependencies): Promise<FastifyInstance> {
  const app = fastify({
    logger: dependencies.logger,
    // Reject what breaks a schema instead of converting a type or dropping an unknown field (CODE-18).
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
  });
  await app.register(fastifyCookie);
  // A name of no account still costs one hash, so that the time of the answer does not tell which names exist.
  const unknownAccountHash = await hashPassword(randomBytes(16).toString('base64url'));
  // Strict keeps the cookie off requests that start on another site; HttpOnly keeps it from scripts on the pages.
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'strict',
    secure: dependencies.secureCookie,
    path: '/api',
  } as const;

  const sessionOf = (request: FastifyRequest): Session | undefined => {
    const id = request.cookies[sessionCookie];
    return id === undefined ? undefined : dependencies.sessions.find(id);
  };
  const notSignedIn = (reply: FastifyReply) =>
    reply.code(401).send({ code: 'NOT_SIGNED_IN', message: 'Sign in first' });

  /** Whether the captcha lets a sign-in go on. It does when Cloudflare cannot tell, as the accounts are public. */
  const passesCaptcha = async (request: FastifyRequest<{ Body: SignIn }>): Promise<boolean> => {
    const { captchaToken } = request.body;
    if (dependencies.verifyCaptcha === undefined) {
      return true;
    }
    if (captchaToken === undefined) {
      return false;
    }
    try {
      return await dependencies.verifyCaptcha(captchaToken);
    } catch (error) {
      if (!(error instanceof CaptchaUnavailableError)) {
        throw error;
      }
      request.log.warn({ err: error }, 'Captcha not checked, so the sign-in goes on without it');
      return true;
    }
  };

  app.setErrorHandler((error, request, reply) => {
    const status = statusOf(error);
    if (status < 500) {
      request.log.info({ err: error }, 'Request refused');
      return reply.code(status).send({ code: 'INVALID_REQUEST', message: 'The request is not valid' });
    }
    request.log.error({ err: error }, 'Request failed');
    return reply.code(500).send({ code: 'INTERNAL_ERROR', message: 'The demo school server failed' });
  });

  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({ code: 'NOT_FOUND', message: 'No route serves this path' }),
  );

  // A host or an uptime monitor checks that the server is up, without a session; Fastify answers its HEAD too.
  app.get('/health', { schema: { response: { 200: healthBody } } }, async () => ({ status: 'ok' }));

  app.post<{ Body: SignIn }>(
    '/api/session',
    { schema: { headers: cookieHeaders, body: signInBody, response: { 401: errorBody, 403: errorBody } } },
    async (request, reply) => {
      if (!(await passesCaptcha(request))) {
        request.log.info('Sign-in refused by the captcha');
        return reply.code(403).send({ code: 'CAPTCHA_FAILED', message: 'The captcha is missing or not valid' });
      }
      const account = dependencies.accounts.find((candidate) => candidate.username === request.body.username);
      const matches = await verifyPassword(request.body.password, account?.passwordHash ?? unknownAccountHash);
      if (account === undefined || !matches) {
        request.log.info('Sign-in refused');
        return reply.code(401).send({ code: 'SIGN_IN_FAILED', message: 'Wrong username or password' });
      }
      const session = dependencies.sessions.open(account.studentId);
      request.log.info({ studentId: account.studentId }, 'Student signed in');
      return reply
        .setCookie(sessionCookie, session.id, { ...cookieOptions, maxAge: sessionLifetimeMs / 1000 })
        .code(204)
        .send();
    },
  );

  app.get(
    '/api/session',
    { schema: { headers: cookieHeaders, response: { 200: studentBody, 401: errorBody } } },
    async (request, reply) => {
      const session = sessionOf(request);
      const account = dependencies.accounts.find((candidate) => candidate.studentId === session?.studentId);
      return account === undefined ? notSignedIn(reply) : { displayName: account.displayName };
    },
  );

  app.delete('/api/session', { schema: { headers: cookieHeaders } }, async (request, reply) => {
    const session = sessionOf(request);
    if (session !== undefined) {
      dependencies.sessions.close(session.id);
    }
    return reply.clearCookie(sessionCookie, cookieOptions).code(204).send();
  });

  app.post(
    '/api/tickets',
    { schema: { headers: cookieHeaders, response: { 200: ticketBody, 401: errorBody, 503: errorBody } } },
    async (request, reply) => {
      const session = sessionOf(request);
      if (session === undefined) {
        return notSignedIn(reply);
      }
      try {
        const ticket = await dependencies.issueTicket(session.studentId);
        // A ticket lets anyone act as the student until it expires, so no cache may keep it.
        return reply.header('Cache-Control', 'no-store').send(ticket);
      } catch (error) {
        if (!(error instanceof TicketUnavailableError)) {
          throw error;
        }
        request.log.warn({ err: error, studentId: session.studentId }, 'No ticket for the student');
        return reply.code(503).send({ code: 'TICKET_UNAVAILABLE', message: 'No ticket can be issued now' });
      }
    },
  );

  app.get(
    '/api/catalog',
    { schema: { headers: cookieHeaders, response: { 200: catalogBody, 401: errorBody } } },
    async (request, reply) => (sessionOf(request) === undefined ? notSignedIn(reply) : dependencies.catalog),
  );

  return app;
}

/** The status that Fastify sets on an error it raises, such as `400` for a schema; any other error is a `500`. */
function statusOf(error: unknown): number {
  const statusCode = typeof error === 'object' && error !== null ? (error as { statusCode?: unknown }).statusCode : 500;
  return typeof statusCode === 'number' ? statusCode : 500;
}
