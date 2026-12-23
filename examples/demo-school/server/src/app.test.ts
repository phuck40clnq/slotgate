import type { LightMyRequestResponse } from 'fastify';
import { describe, expect, it, onTestFinished } from 'vitest';
import { seededAccounts } from './accounts.ts';
import { type AppDependencies, buildApp, sessionCookie } from './app.ts';
import { CaptchaUnavailableError, type VerifyCaptcha } from './captcha.ts';
import { seededCatalog } from './catalog.ts';
import { createSessionStore, sessionLifetimeMs } from './sessions.ts';
import { type IssueTicket, TicketUnavailableError } from './tickets.ts';

const firstStudent = seededAccounts[0];
const tenOClock = Date.parse('2026-11-27T10:00:00.000Z');

const ticketOf: IssueTicket = async (studentId) => ({
  ticket: `ticket-of-${studentId}`,
  expiresAt: '2026-11-27T10:15:00.000Z',
});

async function serverWith(overrides: Partial<AppDependencies> = {}) {
  const clock = { time: tenOClock };
  const app = await buildApp({
    accounts: seededAccounts,
    catalog: seededCatalog,
    sessions: createSessionStore({ now: () => clock.time, newId: () => 'session-1' }),
    issueTicket: ticketOf,
    secureCookie: false,
    logger: false,
    ...overrides,
  });
  onTestFinished(() => app.close());
  return { app, clock };
}

function signIn(app: Awaited<ReturnType<typeof buildApp>>, username = 'sv01', password = 'demo-sv01') {
  return app.inject({ method: 'POST', url: '/api/session', payload: { username, password } });
}

function sessionCookieOf(response: LightMyRequestResponse) {
  return response.cookies.find((cookie) => cookie.name === sessionCookie);
}

const signedInCookie = { [sessionCookie]: 'session-1' };

describe('POST /api/session', () => {
  it('signs a seeded student in with a session cookie that scripts cannot read', async () => {
    const { app } = await serverWith();

    const response = await signIn(app);

    expect(response.statusCode).toBe(204);
    expect(sessionCookieOf(response)).toMatchObject({
      value: 'session-1',
      httpOnly: true,
      sameSite: 'Strict',
      path: '/api',
      maxAge: sessionLifetimeMs / 1000,
    });
  });

  it('marks the session cookie Secure when the configuration asks for it', async () => {
    const { app } = await serverWith({ secureCookie: true });

    const response = await signIn(app);

    expect(sessionCookieOf(response)).toMatchObject({ secure: true });
  });

  it.each([
    ['a wrong password', 'sv01', 'demo-sv02'],
    ['a name of no account', 'sv99', 'demo-sv99'],
  ])('refuses %s without a session cookie', async (_case, username, password) => {
    const { app } = await serverWith();

    const response = await signIn(app, username, password);

    expect([response.statusCode, response.json().code, sessionCookieOf(response)]).toEqual([
      401,
      'SIGN_IN_FAILED',
      undefined,
    ]);
  });

  it.each([
    ['no password', { username: 'sv01' }],
    ['an empty name', { username: '', password: 'demo-sv01' }],
    ['a name that is not text', { username: 1, password: 'demo-sv01' }],
    ['a field the form does not have', { username: 'sv01', password: 'demo-sv01', role: 'admin' }],
  ])('refuses a body with %s as an invalid request', async (_case, payload) => {
    const { app } = await serverWith();

    const response = await app.inject({ method: 'POST', url: '/api/session', payload });

    expect([response.statusCode, response.json().code]).toEqual([400, 'INVALID_REQUEST']);
  });
});

describe('POST /api/session with a captcha', () => {
  const acceptsGoodToken: VerifyCaptcha = async (token) => token === 'good-token';
  const cannotTell: VerifyCaptcha = () => Promise.reject(new CaptchaUnavailableError('Cloudflare cannot be reached'));

  async function signInWithCaptcha(verifyCaptcha: VerifyCaptcha | undefined, fields: Record<string, string>) {
    const { app } = await serverWith({ verifyCaptcha });
    const payload = { username: 'sv01', password: 'demo-sv01', ...fields };
    return app.inject({ method: 'POST', url: '/api/session', payload });
  }

  it('signs a student in when Cloudflare accepts the token', async () => {
    const response = await signInWithCaptcha(acceptsGoodToken, { captchaToken: 'good-token' });

    expect(response.statusCode).toBe(204);
  });

  it.each([
    ['no token', {}],
    ['a token that Cloudflare refuses', { captchaToken: 'used-token' }],
    ['a refused token, whatever the password', { captchaToken: 'used-token', password: 'wrong' }],
  ])('refuses %s without a session cookie', async (_case, fields) => {
    const response = await signInWithCaptcha(acceptsGoodToken, fields);

    expect([response.statusCode, response.json().code, sessionCookieOf(response)]).toEqual([
      403,
      'CAPTCHA_FAILED',
      undefined,
    ]);
  });

  it.each([
    ['signs a student in', 'demo-sv01', 204],
    ['still refuses a wrong password', 'wrong', 401],
  ])('%s when Cloudflare cannot tell', async (_case, password, status) => {
    const response = await signInWithCaptcha(cannotTell, { captchaToken: 'any-token', password });

    expect(response.statusCode).toBe(status);
  });

  it('ignores a token while the captcha is off, so that the pages can send one first', async () => {
    const response = await signInWithCaptcha(undefined, { captchaToken: 'any-token' });

    expect(response.statusCode).toBe(204);
  });
});

describe('GET /api/session', () => {
  it('names the signed-in student', async () => {
    const { app } = await serverWith();
    await signIn(app);

    const response = await app.inject({ method: 'GET', url: '/api/session', cookies: signedInCookie });

    expect([response.statusCode, response.json()]).toEqual([200, { displayName: firstStudent?.displayName }]);
  });

  it.each([
    ['no session cookie', {}],
    ['a session cookie the server never gave', { [sessionCookie]: 'forged' }],
  ])('answers that nobody is signed in with %s', async (_case, cookies) => {
    const { app } = await serverWith();
    await signIn(app);

    const response = await app.inject({ method: 'GET', url: '/api/session', cookies });

    expect([response.statusCode, response.json().code]).toEqual([401, 'NOT_SIGNED_IN']);
  });

  it('answers that nobody is signed in once the session has expired', async () => {
    const { app, clock } = await serverWith();
    await signIn(app);
    clock.time += sessionLifetimeMs;

    const response = await app.inject({ method: 'GET', url: '/api/session', cookies: signedInCookie });

    expect(response.statusCode).toBe(401);
  });
});

describe('DELETE /api/session', () => {
  it('signs the student out and clears the session cookie', async () => {
    const { app } = await serverWith();
    await signIn(app);

    const response = await app.inject({ method: 'DELETE', url: '/api/session', cookies: signedInCookie });

    const after = await app.inject({ method: 'GET', url: '/api/session', cookies: signedInCookie });
    expect([response.statusCode, sessionCookieOf(response)?.value, after.statusCode]).toEqual([204, '', 401]);
  });
});

describe('POST /api/tickets', () => {
  it('hands the signed-in student a ticket that no cache may keep', async () => {
    const { app } = await serverWith();
    await signIn(app);

    const response = await app.inject({ method: 'POST', url: '/api/tickets', cookies: signedInCookie });

    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.json()).toEqual({
      ticket: `ticket-of-${firstStudent?.studentId}`,
      expiresAt: '2026-11-27T10:15:00.000Z',
    });
  });

  it('hands no ticket to someone who has not signed in', async () => {
    const { app } = await serverWith();

    const response = await app.inject({ method: 'POST', url: '/api/tickets' });

    expect([response.statusCode, response.json().code]).toEqual([401, 'NOT_SIGNED_IN']);
  });

  it('says that no ticket can be issued now, without the reason', async () => {
    const issueTicket: IssueTicket = async () => {
      throw new TicketUnavailableError('Slot Gate cannot be reached');
    };
    const { app } = await serverWith({ issueTicket });
    await signIn(app);

    const response = await app.inject({ method: 'POST', url: '/api/tickets', cookies: signedInCookie });

    expect([response.statusCode, response.json()]).toEqual([
      503,
      { code: 'TICKET_UNAVAILABLE', message: 'No ticket can be issued now' },
    ]);
  });

  it('answers an unexpected failure as an internal error, without its details', async () => {
    const issueTicket: IssueTicket = async () => {
      throw new Error('Simulated failure with a secret detail');
    };
    const { app } = await serverWith({ issueTicket });
    await signIn(app);

    const response = await app.inject({ method: 'POST', url: '/api/tickets', cookies: signedInCookie });

    expect([response.statusCode, response.json()]).toEqual([
      500,
      { code: 'INTERNAL_ERROR', message: 'The demo school server failed' },
    ]);
  });
});

describe('GET /api/catalog', () => {
  it('hands the signed-in student the catalog of the school', async () => {
    const { app } = await serverWith();
    await signIn(app);

    const response = await app.inject({ method: 'GET', url: '/api/catalog', cookies: signedInCookie });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(seededCatalog);
  });

  it('hands no catalog to someone who has not signed in', async () => {
    const { app } = await serverWith();

    const response = await app.inject({ method: 'GET', url: '/api/catalog' });

    expect([response.statusCode, response.json().code]).toEqual([401, 'NOT_SIGNED_IN']);
  });
});

describe('GET and HEAD /health', () => {
  it('answers that the server is up without a session cookie', async () => {
    const { app } = await serverWith();

    const response = await app.inject({ method: 'GET', url: '/health' });

    expect([response.statusCode, response.json()]).toEqual([200, { status: 'ok' }]);
  });

  it('answers the HEAD of an uptime monitor with 200 and no body', async () => {
    const { app } = await serverWith();

    const response = await app.inject({ method: 'HEAD', url: '/health' });

    expect([response.statusCode, response.body]).toEqual([200, '']);
  });
});

describe('an unknown path', () => {
  it('answers that no route serves it', async () => {
    const { app } = await serverWith();

    const response = await app.inject({ method: 'GET', url: '/api/nothing' });

    expect([response.statusCode, response.json().code]).toEqual([404, 'NOT_FOUND']);
  });
});
