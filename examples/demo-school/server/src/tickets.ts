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

/** Where the school asks for tickets, and the API key that proves which school asks. */
export interface TicketIssuerConfig {
  readonly slotGateUrl: string;
  readonly apiKey: string;
  readonly timeoutMs: number;
}

/**
 * Asks Slot Gate for a ticket with the API key of the school (ADR-0012). The key stays on this server: no error names
 * it, and a redirect fails, because following one would send the key to another address.
 */
export function createTicketIssuer({ slotGateUrl, apiKey, timeoutMs }: TicketIssuerConfig): IssueTicket {
  const url = new URL('/api/auth/student-tickets', slotGateUrl);
  return async (studentId) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Api-Key': apiKey },
      body: JSON.stringify({ studentId }),
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    }).catch((error: unknown) => {
      throw new TicketUnavailableError('Slot Gate cannot be reached', { cause: error });
    });
    const body: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      throw new TicketUnavailableError(`Slot Gate answered ${response.status} ${codeOf(body)}`);
    }
    if (!isTicket(body)) {
      throw new TicketUnavailableError('Slot Gate answered without a ticket');
    }
    return { ticket: body.ticket, expiresAt: body.expiresAt };
  };
}

function isTicket(body: unknown): body is Ticket {
  const { ticket, expiresAt } = (body ?? {}) as Partial<Record<keyof Ticket, unknown>>;
  return typeof ticket === 'string' && typeof expiresAt === 'string';
}

function codeOf(body: unknown): string {
  const code = typeof body === 'object' && body !== null ? (body as { readonly code?: unknown }).code : undefined;
  return typeof code === 'string' ? code : 'without an error code';
}
