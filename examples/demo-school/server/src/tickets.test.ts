import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';
import { describe, expect, it, onTestFinished } from 'vitest';
import { createTicketIssuer, TicketUnavailableError } from './tickets.ts';

const studentId = 'dea3699b-4059-47fd-90f9-b43d18cdb65f';
const apiKey = 'sg_sandbox_made-up-for-this-test';
const issuedTicket = { ticket: 'header.claims.signature', expiresAt: '2026-11-27T10:15:00Z' };

/** Starts a server that stands in for the gateway, and returns its address. */
async function startSlotGate(answer: (request: IncomingMessage, response: ServerResponse) => void): Promise<string> {
  const server = createServer(answer);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

function answering(status: number, body: string, headers: Record<string, string> = {}) {
  return (_request: IncomingMessage, response: ServerResponse) => response.writeHead(status, headers).end(body);
}

const issuerAt = (slotGateUrl: string, timeoutMs = 4000) => createTicketIssuer({ slotGateUrl, apiKey, timeoutMs });

describe('createTicketIssuer', () => {
  it('asks for a ticket for the student with the API key of the school', async () => {
    let asked: unknown;
    const slotGateUrl = await startSlotGate(async (request, response) => {
      const body = JSON.parse(await text(request));
      asked = { method: request.method, url: request.url, apiKey: request.headers['x-api-key'], body };
      response.writeHead(200).end(JSON.stringify(issuedTicket));
    });

    const ticket = await issuerAt(slotGateUrl)(studentId);

    expect(ticket).toEqual(issuedTicket);
    expect(asked).toEqual({ method: 'POST', url: '/api/auth/student-tickets', apiKey, body: { studentId } });
  });

  it.each([
    ['a refused key', answering(401, '{"code":"API_KEY_REVOKED"}'), 'Slot Gate answered 401 API_KEY_REVOKED'],
    ['a page instead of an error', answering(502, '<html>'), 'Slot Gate answered 502 without an error code'],
    ['an answer without a ticket', answering(200, '{}'), 'Slot Gate answered without a ticket'],
    ['an answer that is not JSON', answering(200, 'ok'), 'Slot Gate answered without a ticket'],
    ['a redirect', answering(302, '', { Location: 'http://127.0.0.1:1/' }), 'Slot Gate cannot be reached'],
  ])('has no ticket after %s', async (_case, answer, reason) => {
    const issueTicket = issuerAt(await startSlotGate(answer));

    const issuing = issueTicket(studentId);

    await expect(issuing).rejects.toThrow(new TicketUnavailableError(reason));
  });

  it('stops waiting when Slot Gate does not answer in time', async () => {
    const issueTicket = issuerAt(await startSlotGate(() => undefined), 50);

    const issuing = issueTicket(studentId);

    await expect(issuing).rejects.toThrow(new TicketUnavailableError('Slot Gate cannot be reached'));
  });

  it('never names the API key in an error', async () => {
    const issueTicket = issuerAt(await startSlotGate(answering(401, '{"code":"API_KEY_INVALID"}')));

    const error = await issueTicket(studentId).catch((refused: unknown) => refused);

    expect(error).toBeInstanceOf(TicketUnavailableError);
    expect(JSON.stringify(error, Object.getOwnPropertyNames(error))).not.toContain(apiKey);
  });
});
