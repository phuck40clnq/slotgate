import {
  type Catalog,
  type SchoolServer,
  SchoolServerError,
  type Session,
  type Student,
  type Ticket,
} from '../app/school-server.ts';
import { aCatalog, aCatalogSection } from './fixtures.ts';

/** The demo school server written by hand for page tests, with one account, tickets it counts and a catalog to set. */
export class FakeSchoolServer implements SchoolServer {
  ticketsIssued = 0;
  /** The catalog it hands out; by default the school's data on `aSection` only. */
  catalog: Catalog = aCatalog(aCatalogSection());
  /** The error it rejects a read of the catalog with, while set. */
  catalogFailure: Error | undefined;
  /** The only captcha token it accepts, while set; without one it asks for no captcha. */
  acceptedCaptchaToken: string | undefined;
  #student: Student | undefined;

  constructor(signedIn = true) {
    this.#student = signedIn ? { displayName: 'Sinh viên Demo 01' } : undefined;
  }

  async readSession(_signal?: AbortSignal): Promise<Session> {
    return this.#student === undefined ? { kind: 'signed-out' } : { kind: 'signed-in', student: this.#student };
  }

  async signIn(username: string, password: string, captchaToken?: string): Promise<boolean> {
    if (this.acceptedCaptchaToken !== undefined && captchaToken !== this.acceptedCaptchaToken) {
      throw new SchoolServerError(403, 'CAPTCHA_FAILED');
    }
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

  async readCatalog(_signal?: AbortSignal): Promise<Catalog> {
    if (this.catalogFailure !== undefined) {
      throw this.catalogFailure;
    }
    return this.catalog;
  }
}
