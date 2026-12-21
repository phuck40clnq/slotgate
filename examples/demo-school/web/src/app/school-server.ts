/** A failure answer of the demo school server, with its status and the stable code of its body. */
export class SchoolServerError extends Error {
  override name = 'SchoolServerError';
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super(`The demo school server answered ${status} ${code}`);
    this.status = status;
    this.code = code;
  }
}

/** The student whom the session cookie names. */
export interface Student {
  readonly displayName: string;
}

/** A Slot Gate ticket for the signed-in student, and the time it expires (TS-12). */
export interface Ticket {
  readonly ticket: string;
  readonly expiresAt: string;
}

/** A day of the week: 2 for Monday to 7 for Saturday, as Vietnamese timetables write "Thứ 2" to "Thứ 7". */
export type Weekday = 2 | 3 | 4 | 5 | 6 | 7;

/** When and where a section meets each week. */
export interface Meeting {
  readonly day: Weekday;
  readonly firstPeriod: number;
  readonly lastPeriod: number;
  readonly room: string;
}

/** The school's own data on one section, joined to the section of Slot Gate by `code`. */
export interface CatalogSection {
  readonly code: string;
  /** Shared by every section of one course. */
  readonly courseCode: string;
  readonly credits: number;
  readonly lecturer: string;
  /** In Vietnamese đồng. */
  readonly tuition: number;
  readonly meetings: readonly Meeting[];
}

/** The school's data for its registration round: the time zone it shows dates in, the credits allowed, its sections. */
export interface Catalog {
  readonly timeZone: string;
  readonly credits: { readonly min: number; readonly max: number };
  readonly sections: readonly CatalogSection[];
}

/** Who the session cookie names, if anyone; the query cache cannot hold `undefined`. */
export type Session = { readonly kind: 'signed-out' } | { readonly kind: 'signed-in'; readonly student: Student };

/** The calls the pages make to the demo school's own server; in development the Vite proxy forwards them. */
export interface SchoolServer {
  readSession(signal?: AbortSignal): Promise<Session>;
  /**
   * Whether the username and the password matched a seeded account.
   *
   * @throws {SchoolServerError} `CAPTCHA_FAILED` when the server wants a captcha and the token is missing or refused.
   */
  signIn(username: string, password: string, captchaToken?: string): Promise<boolean>;
  signOut(): Promise<void>;
  issueTicket(signal?: AbortSignal): Promise<Ticket>;
  readCatalog(signal?: AbortSignal): Promise<Catalog>;
}

/** Calls the server at `origin`, sending its session cookie with every call. */
export function createSchoolServer(origin: string): SchoolServer {
  const call = (path: string, init: RequestInit) =>
    fetch(new URL(path, origin), {
      ...init,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...init.headers },
    });
  return {
    readSession: async (signal) => {
      const response = await call('/api/session', { signal });
      return response.status === 401
        ? { kind: 'signed-out' }
        : { kind: 'signed-in', student: await bodyOf<Student>(response) };
    },
    signIn: async (username, password, captchaToken) => {
      const response = await call('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, captchaToken }),
      });
      if (response.status === 401) {
        return false;
      }
      await bodyOf<undefined>(response);
      return true;
    },
    signOut: async () => {
      await bodyOf<undefined>(await call('/api/session', { method: 'DELETE' }));
    },
    issueTicket: async (signal) => bodyOf<Ticket>(await call('/api/tickets', { method: 'POST', signal })),
    readCatalog: async (signal) => bodyOf<Catalog>(await call('/api/catalog', { signal })),
  };
}

async function bodyOf<T>(response: Response): Promise<T> {
  if (response.status === 204) {
    return undefined as T;
  }
  const body: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const code = typeof body === 'object' && body !== null ? (body as { readonly code?: unknown }).code : undefined;
    throw new SchoolServerError(response.status, typeof code === 'string' ? code : 'UNREADABLE_RESPONSE');
  }
  // The routes of the server declare their response schemas, so the shape is not checked a second time.
  return body as T;
}
