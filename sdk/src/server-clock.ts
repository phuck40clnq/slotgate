/** Estimates the clock of Slot Gate from the `Date` header of its answers. */
export interface ServerClock {
  /** The estimated time of Slot Gate now, or the local time while no answer has carried a `Date`. */
  now(): Date;
  /** Learns from an answer; one without a readable `Date`, such as one the gateway makes itself, changes nothing. */
  observe(response: Response): void;
}

// `Date` counts whole seconds and drops the fraction, so the clock of Slot Gate is up to one second past it. Taking
// the end of that second makes a countdown lean towards showing less time than a hold has left.
const dateResolutionMs = 1000;

/** Creates a clock that reads the local time from `localNow`, in milliseconds since the epoch. */
export function createServerClock(localNow: () => number): ServerClock {
  let offsetMs = 0;
  return {
    now: () => new Date(localNow() + offsetMs),
    observe: (response) => {
      const date = response.headers.get('Date');
      const serverTime = date === null ? Number.NaN : Date.parse(date);
      if (!Number.isNaN(serverTime)) {
        offsetMs = serverTime + dateResolutionMs - localNow();
      }
    },
  };
}
