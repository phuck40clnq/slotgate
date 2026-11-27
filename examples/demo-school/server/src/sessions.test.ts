import { describe, expect, it } from 'vitest';
import { createSessionStore, sessionLifetimeMs } from './sessions.ts';

const studentId = 'dea3699b-4059-47fd-90f9-b43d18cdb65f';

function storeAt(clock: { time: number }) {
  let next = 0;
  return createSessionStore({ now: () => clock.time, newId: () => `session-${++next}` });
}

describe('createSessionStore', () => {
  it('finds an open session by its ID', () => {
    const store = storeAt({ time: 0 });
    const session = store.open(studentId);

    const found = store.find(session.id);

    expect(found).toEqual({ id: 'session-1', studentId, expiresAt: sessionLifetimeMs });
  });

  it('forgets a session once its lifetime has passed', () => {
    const clock = { time: 0 };
    const store = storeAt(clock);
    const session = store.open(studentId);

    clock.time = sessionLifetimeMs;

    expect(store.find(session.id)).toBeUndefined();
  });

  it('forgets a closed session', () => {
    const store = storeAt({ time: 0 });
    const session = store.open(studentId);

    store.close(session.id);

    expect(store.find(session.id)).toBeUndefined();
  });

  it('knows no session by an ID it never gave', () => {
    const store = storeAt({ time: 0 });

    const found = store.find('session-of-someone-else');

    expect(found).toBeUndefined();
  });
});
