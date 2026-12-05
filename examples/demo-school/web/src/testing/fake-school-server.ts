import type { SchoolServer, Session, Student, Ticket } from '../app/school-server.ts';

/** The demo school server written by hand for page tests, with one account and tickets it counts. */
export class FakeSchoolServer implements SchoolServer {
  ticketsIssued = 0;
  #student: Student | undefined;

  constructor(signedIn = true) {
    this.#student = signedIn ? { displayName: 'Sinh viên Demo 01' } : undefined;
  }

  async readSession(_signal?: AbortSignal): Promise<Session> {
    return this.#student === undefined ? { kind: 'signed-out' } : { kind: 'signed-in', student: this.#student };
  }

  async signIn(username: string, password: string): Promise<boolean> {
    if (username !== 'sv01' || password !== 'demo-sv01') {
      return false;
    }
    this.#student = { displayName: 'Sinh viên Demo 01' };
    return true;
  }

  async signOut(): Promise<void> {
    this.#student = undefined;
  }

  async issueTicket(_signal?: AbortSignal): Promise<Ticket> {
    this.ticketsIssued += 1;
    return { ticket: `ticket-${this.ticketsIssued}`, expiresAt: '2026-11-27T10:15:00.000Z' };
  }
}
