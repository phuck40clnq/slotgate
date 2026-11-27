/** A signed-in student, known by the ID in the session cookie until `expiresAt`, in milliseconds since the epoch. */
export interface Session {
  readonly id: string;
  readonly studentId: string;
  readonly expiresAt: number;
}

/** The signed-in students of this server; a restart signs everyone out. */
export interface SessionStore {
  open(studentId: string): Session;
  /** The session with this ID, or `undefined` when there is none or it has expired. */
  find(id: string): Session | undefined;
  close(id: string): void;
}

/** How long a session lasts after sign-in. Assumption: one registration sitting fits in it. */
export const sessionLifetimeMs = 30 * 60 * 1000;

export function createSessionStore(dependencies: {
  readonly now: () => number;
  readonly newId: () => string;
}): SessionStore {
  const sessions = new Map<string, Session>();
  const isExpired = (session: Session) => session.expiresAt <= dependencies.now();
  return {
    open: (studentId) => {
      for (const [id, session] of sessions) {
        if (isExpired(session)) {
          sessions.delete(id);
        }
      }
      const session = { id: dependencies.newId(), studentId, expiresAt: dependencies.now() + sessionLifetimeMs };
      sessions.set(session.id, session);
      return session;
    },
    find: (id) => {
      const session = sessions.get(id);
      if (session === undefined || isExpired(session)) {
        sessions.delete(id);
        return undefined;
      }
      return session;
    },
    close: (id) => {
      sessions.delete(id);
    },
  };
}
