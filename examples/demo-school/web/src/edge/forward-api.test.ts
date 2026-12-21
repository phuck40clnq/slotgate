// @vitest-environment node
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';
import { describe, expect, it, onTestFinished } from 'vitest';
import { forwardToSchoolServer } from './forward-api.ts';

const pages = 'https://demo-school.example.test';

/** Starts a server that stands in for the server of the demo school, and returns its address. */
async function startSchoolServer(answer: (request: IncomingMessage, response: ServerResponse) => void) {
  const server = createServer(answer);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe('forwardToSchoolServer', () => {
  it('sends the method, path, query, cookie and body to the server of the school', async () => {
    let received: unknown;
    const schoolServer = await startSchoolServer(async (request, response) => {
      const { method, url, headers } = request;
      received = { method, url, cookie: headers.cookie, body: await text(request) };
      response.writeHead(204).end();
    });
    const request = new Request(`${pages}/api/session?from=page`, {
      method: 'POST',
      headers: { cookie: 'demo_school_session=session-1', 'Content-Type': 'application/json' },
      body: '{"username":"sv01"}',
    });

    await forwardToSchoolServer(request, schoolServer);

    expect(received).toEqual({
      method: 'POST',
      url: '/api/session?from=page',
      cookie: 'demo_school_session=session-1',
      body: '{"username":"sv01"}',
    });
  });

  it('hands back the status, the body and the cookie without a change', async () => {
    const cookie = 'demo_school_session=session-1; Path=/api; HttpOnly; Secure; SameSite=Strict';
    const schoolServer = await startSchoolServer((_request, response) => {
      response.writeHead(401, { 'Set-Cookie': cookie }).end('{"code":"NOT_SIGNED_IN"}');
    });

    const response = await forwardToSchoolServer(new Request(`${pages}/api/session`), schoolServer);

    expect(response.status).toBe(401);
    expect(response.headers.getSetCookie()).toEqual([cookie]);
    expect(await response.json()).toEqual({ code: 'NOT_SIGNED_IN' });
  });

  it('keeps the address of the school server for a path that looks like another address', async () => {
    const schoolServer = await startSchoolServer((request, response) => response.end(request.url));

    const response = await forwardToSchoolServer(new Request(`${pages}//other.example.test/api`), schoolServer);

    expect(await response.text()).toBe('//other.example.test/api');
  });

  it('leaves a redirect to the browser', async () => {
    const schoolServer = await startSchoolServer((_request, response) => {
      response.writeHead(302, { Location: 'https://other.example.test/' }).end();
    });

    const response = await forwardToSchoolServer(new Request(`${pages}/api/session`), schoolServer);

    expect(response.status).toBe(302);
  });
});
