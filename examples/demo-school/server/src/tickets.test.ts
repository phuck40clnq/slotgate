import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDevTicketIssuer, TicketUnavailableError } from './tickets.ts';

const studentId = 'dea3699b-4059-47fd-90f9-b43d18cdb65f';
const tenOClock = Date.parse('2026-11-27T10:00:00.000Z');

/** A JWT that expires at `exp`, with a signature that only the gateway would check. */
function ticketExpiringAt(exp: number): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${part({ alg: 'RS256' })}.${part({ sub: studentId, exp })}.signature`;
}

describe('createDevTicketIssuer', () => {
  let folder = '';

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'dev-tickets-'));
  });

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  async function issuerFor(content: string) {
    const file = join(folder, 'dev-tickets.json');
    await writeFile(file, content);
    return createDevTicketIssuer(file, () => tenOClock);
  }

  it('hands out the ticket of the student with the time it expires', async () => {
    const ticket = ticketExpiringAt(tenOClock / 1000 + 900);
    const issueTicket = await issuerFor(JSON.stringify({ [studentId]: ticket }));

    const issued = await issueTicket(studentId);

    expect(issued).toEqual({ ticket, expiresAt: '2026-11-27T10:15:00.000Z' });
  });

  it.each([
    ['no ticket for the student', JSON.stringify({ 'another-student': ticketExpiringAt(tenOClock / 1000 + 900) })],
    ['an expired ticket', JSON.stringify({ [studentId]: ticketExpiringAt(tenOClock / 1000) })],
    ['a ticket that is not a JWT', JSON.stringify({ [studentId]: 'not-a-jwt' })],
    ['a ticket without exp', JSON.stringify({ [studentId]: `e30.${Buffer.from('{}').toString('base64url')}.s` })],
    ['text that is not JSON', 'tickets'],
    ['a list instead of an object', JSON.stringify([ticketExpiringAt(tenOClock / 1000 + 900)])],
  ])('refuses to hand out a ticket from a file with %s', async (_case, content) => {
    const issueTicket = await issuerFor(content);

    const issuing = issueTicket(studentId);

    await expect(issuing).rejects.toBeInstanceOf(TicketUnavailableError);
  });

  it('refuses to hand out a ticket when the file is missing', async () => {
    const issueTicket = createDevTicketIssuer(join(folder, 'missing.json'), () => tenOClock);

    const issuing = issueTicket(studentId);

    await expect(issuing).rejects.toBeInstanceOf(TicketUnavailableError);
  });
});
