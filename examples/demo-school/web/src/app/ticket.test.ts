import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSchoolServer } from '../testing/fake-school-server.ts';
import { ticketFrom } from './ticket.ts';

// The fake server issues tickets that expire at 10:15.
const issuedAt = '2026-11-27T10:00:00.000Z';

describe('ticketFrom', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(issuedAt));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives the SDK the ticket of the signed-in student', async () => {
    const getTicket = ticketFrom(new QueryClient(), new FakeSchoolServer());

    const ticket = await getTicket();

    expect(ticket).toBe('ticket-1');
  });

  it('keeps the ticket until shortly before it expires', async () => {
    const server = new FakeSchoolServer();
    const getTicket = ticketFrom(new QueryClient(), server);
    await getTicket();
    vi.setSystemTime(new Date('2026-11-27T10:14:00.000Z'));

    const ticket = await getTicket();

    expect([ticket, server.ticketsIssued]).toEqual(['ticket-1', 1]);
  });

  it('asks for a new ticket in the last 30 seconds of the current one', async () => {
    const server = new FakeSchoolServer();
    const getTicket = ticketFrom(new QueryClient(), server);
    await getTicket();
    vi.setSystemTime(new Date('2026-11-27T10:14:40.000Z'));

    const ticket = await getTicket();

    expect([ticket, server.ticketsIssued]).toEqual(['ticket-2', 2]);
  });
});
