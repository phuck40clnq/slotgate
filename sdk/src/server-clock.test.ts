import { describe, expect, it } from 'vitest';
import { createServerClock } from './server-clock.ts';

const tenOClock = Date.parse('2026-11-27T10:00:00.000Z');

function answerWithDate(date: string): Response {
  return new Response(null, { headers: { Date: date } });
}

describe('createServerClock', () => {
  it('reads the local time while no answer has carried a Date', () => {
    const clock = createServerClock(() => tenOClock);

    expect(clock.now().toISOString()).toBe('2026-11-27T10:00:00.000Z');
  });

  it('follows the Date of the last answer, at the end of its second', () => {
    let localTime = tenOClock;
    const clock = createServerClock(() => localTime);
    clock.observe(answerWithDate('Fri, 27 Nov 2026 10:00:30 GMT'));

    localTime += 5_000;

    expect(clock.now().toISOString()).toBe('2026-11-27T10:00:36.000Z');
  });

  it('keeps its estimate when an answer has no Date', () => {
    const clock = createServerClock(() => tenOClock);
    clock.observe(answerWithDate('Fri, 27 Nov 2026 10:00:30 GMT'));

    clock.observe(new Response(null));

    expect(clock.now().toISOString()).toBe('2026-11-27T10:00:31.000Z');
  });

  it('keeps its estimate when the Date cannot be read', () => {
    const clock = createServerClock(() => tenOClock);
    clock.observe(answerWithDate('Fri, 27 Nov 2026 10:00:30 GMT'));

    clock.observe(answerWithDate('soon'));

    expect(clock.now().toISOString()).toBe('2026-11-27T10:00:31.000Z');
  });
});
