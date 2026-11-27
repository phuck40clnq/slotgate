import { useEffect, useState } from 'react';

const tickMs = 1000;

/** The seconds left until `expiresAt` at `now`, rounded up so that the last second still shows, and 0 after it. */
export function secondsLeft(expiresAt: string, now: Date): number {
  const leftMs = Date.parse(expiresAt) - now.getTime();
  return leftMs > 0 ? Math.ceil(leftMs / 1000) : 0;
}

/** Writes seconds as minutes and seconds, such as `4:05`. */
export function formatSecondsLeft(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

/** The seconds left until `expiresAt` by the clock `now`, counted again every second until none is left. */
export function useSecondsLeft(expiresAt: string, now: () => Date): number {
  const [seconds, setSeconds] = useState(() => secondsLeft(expiresAt, now()));
  useEffect(() => {
    const timer = setInterval(() => {
      const next = secondsLeft(expiresAt, now());
      setSeconds(next);
      if (next === 0) {
        clearInterval(timer);
      }
    }, tickMs);
    return () => clearInterval(timer);
  }, [expiresAt, now]);
  return seconds;
}
