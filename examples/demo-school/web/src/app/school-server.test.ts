// @vitest-environment node
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it, onTestFinished } from 'vitest';
import { aCatalog, aCatalogSection } from '../testing/fixtures.ts';
import { createSchoolServer, SchoolServerError } from './school-server.ts';

interface Received {
  readonly method: string | undefined;
  readonly path: string | undefined;
  readonly body: string;
}

/** A local HTTP server in the shape of the demo school server, answering every request the same. */
async function schoolServerAnswering(status: number, body?: unknown) {
  const received: Received[] = [];
  const server: Server = createServer(async (request: IncomingMessage, reply) => {
    let text = '';
    for await (const chunk of request) {
      text += chunk;
    }
    received.push({ method: request.method, path: request.url, body: text });
    reply.writeHead(status, body === undefined ? {} : { 'Content-Type': 'application/json' });
    reply.end(body === undefined ? undefined : JSON.stringify(body));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  onTestFinished(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const { port } = server.address() as AddressInfo;
  return { schoolServer: createSchoolServer(`http://127.0.0.1:${port}`), received };
}

describe('createSchoolServer', () => {
  it('reads the signed-in student', async () => {
    const { schoolServer } = await schoolServerAnswering(200, { displayName: 'Sinh viên Demo 01' });

    const student = await schoolServer.readSession();

    expect(student).toEqual({ kind: 'signed-in', student: { displayName: 'Sinh viên Demo 01' } });
  });

  it('reads nobody when the server answers 401', async () => {
    const { schoolServer } = await schoolServerAnswering(401, { code: 'NOT_SIGNED_IN', message: 'Sign in first' });

    const student = await schoolServer.readSession();

    expect(student).toEqual({ kind: 'signed-out' });
  });

  it('posts the username and the password as JSON to sign in', async () => {
    const { schoolServer, received } = await schoolServerAnswering(204);

    const signedIn = await schoolServer.signIn('sv01', 'demo-sv01');

    expect(signedIn).toBe(true);
    expect(received).toEqual([
      { method: 'POST', path: '/api/session', body: JSON.stringify({ username: 'sv01', password: 'demo-sv01' }) },
    ]);
  });

  it('posts the token of the captcha with them when there is one', async () => {
    const { schoolServer, received } = await schoolServerAnswering(204);

    await schoolServer.signIn('sv01', 'demo-sv01', 'token-1');

    expect(received.map(({ body }) => JSON.parse(body))).toEqual([
      { username: 'sv01', password: 'demo-sv01', captchaToken: 'token-1' },
    ]);
  });

  it('rejects a sign-in that the captcha stops with the code of the server', async () => {
    const { schoolServer } = await schoolServerAnswering(403, { code: 'CAPTCHA_FAILED', message: 'Missing' });

    const signingIn = schoolServer.signIn('sv01', 'demo-sv01');

    await expect(signingIn).rejects.toThrow(new SchoolServerError(403, 'CAPTCHA_FAILED'));
  });

  it('reports a refused sign-in as not signed in', async () => {
    const { schoolServer } = await schoolServerAnswering(401, { code: 'SIGN_IN_FAILED', message: 'Wrong' });

    const signedIn = await schoolServer.signIn('sv01', 'wrong');

    expect(signedIn).toBe(false);
  });

  it('deletes the session to sign out', async () => {
    const { schoolServer, received } = await schoolServerAnswering(204);

    await schoolServer.signOut();

    expect(received).toMatchObject([{ method: 'DELETE', path: '/api/session' }]);
  });

  it('posts for a ticket and returns it with its expiry', async () => {
    const ticket = { ticket: 'ticket-1', expiresAt: '2026-11-27T10:15:00.000Z' };
    const { schoolServer, received } = await schoolServerAnswering(200, ticket);

    const issued = await schoolServer.issueTicket();

    expect([issued, received[0]?.method, received[0]?.path]).toEqual([ticket, 'POST', '/api/tickets']);
  });

  it('gets the catalog of the school', async () => {
    const catalog = aCatalog(aCatalogSection());
    const { schoolServer, received } = await schoolServerAnswering(200, catalog);

    const read = await schoolServer.readCatalog();

    expect([read, received[0]?.method, received[0]?.path]).toEqual([catalog, 'GET', '/api/catalog']);
  });

  it.each([
    ['the code of the error body', 503, { code: 'TICKET_UNAVAILABLE', message: 'No ticket' }, 'TICKET_UNAVAILABLE'],
    ['a body without a code', 502, undefined, 'UNREADABLE_RESPONSE'],
  ])('rejects a failure with %s', async (_case, status, body, code) => {
    const { schoolServer } = await schoolServerAnswering(status, body);

    const issuing = schoolServer.issueTicket();

    await expect(issuing).rejects.toEqual(new SchoolServerError(status, code));
  });
});
