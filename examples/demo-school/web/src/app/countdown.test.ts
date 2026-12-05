import { describe, expect, it } from 'vitest';
import { formatSecondsLeft, secondsLeft } from './countdown.ts';

const expiresAt = '2026-11-27T10:05:00Z';

describe('secondsLeft', () => {
  it.each([
    ['five minutes before', '2026-11-27T10:00:00.000Z', 300],
    ['part of a second before', '2026-11-27T10:04:59.800Z', 1],
    ['at the moment it expires', '2026-11-27T10:05:00.000Z', 0],
    ['after it expired', '2026-11-27T10:06:00.000Z', 0],
  ])('counts the seconds left %s', (_case, now, expected) => {
    const seconds = secondsLeft(expiresAt, new Date(now));

    expect(seconds).toBe(expected);
  });
});

describe('formatSecondsLeft', () => {
  it.each([
    [300, '5:00'],
    [65, '1:05'],
    [0, '0:00'],
  ])('writes %i seconds as %s', (seconds, expected) => {
    const text = formatSecondsLeft(seconds);

    expect(text).toBe(expected);
  });
});
