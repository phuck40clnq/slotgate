import { readFile } from 'node:fs/promises';

/** A ticket that the SDK passes to Slot Gate for one student, and the time it expires (TS-12). */
export interface Ticket {
  readonly ticket: string;
  readonly expiresAt: string;
}

/** Gets a ticket for one student. The routes depend on this type only, so that its inside can change alone. */
export type IssueTicket = (studentId: string) => Promise<Ticket>;

/** No ticket can be issued now. The message is for the log, never for a response. */
export class TicketUnavailableError extends Error {
  override name = 'TicketUnavailableError';
}

/**
 * Temporary until Slot Gate issues tickets for the API key of the school: reads tickets made beforehand from a JSON
 * file that maps each student ID to a ticket. The file is read on every call, so new tickets need no restart.
 */
export function createDevTicketIssuer(file: string, now: () => number): IssueTicket {
  return async (studentId) => {
    const tickets = await readTickets(file);
    const ticket = tickets[studentId];
    if (typeof ticket !== 'string') {
      throw new TicketUnavailableError(`${file} holds no ticket for the student ${studentId}`);
    }
    const expiresAtMs = expiryOf(ticket);
    if (expiresAtMs <= now()) {
      throw new TicketUnavailableError(`The ticket of the student ${studentId} in ${file} has expired`);
    }
    return { ticket, expiresAt: new Date(expiresAtMs).toISOString() };
  };
}

async function readTickets(file: string): Promise<Readonly<Record<string, unknown>>> {
  const text = await readFile(file, 'utf8').catch((error: unknown) => {
    throw new TicketUnavailableError(`${file} cannot be read`, { cause: error });
  });
  const tickets = parseJson(text, `${file} is not JSON`);
  if (typeof tickets !== 'object' || tickets === null || Array.isArray(tickets)) {
    throw new TicketUnavailableError(`${file} is not an object from student IDs to tickets`);
  }
  return tickets as Readonly<Record<string, unknown>>;
}

// Reads `exp` without checking the signature: the server only learns when to stop handing the ticket out, and the
// gateway checks the ticket itself.
function expiryOf(ticket: string): number {
  const payload = ticket.split('.')[1];
  const claims = parseJson(Buffer.from(payload ?? '', 'base64url').toString('utf8'), 'A dev ticket is not a JWT');
  const exp = typeof claims === 'object' && claims !== null ? (claims as { readonly exp?: unknown }).exp : undefined;
  if (typeof exp !== 'number') {
    throw new TicketUnavailableError('A dev ticket has no numeric exp claim');
  }
  return exp * 1000;
}

function parseJson(text: string, failure: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new TicketUnavailableError(failure, { cause: error });
  }
}
