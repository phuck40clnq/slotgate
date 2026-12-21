import type { SeatCountsEvent, Section, SectionList, SlotGateClient } from '@slotgate/sdk';
import { focusManager, skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import { isApiError } from './failure-notice.tsx';
import { isTransient } from './query-client.ts';
import { seatCountsKey, sectionsKey } from './query-keys.ts';
import { useSlotGate } from './slot-gate.tsx';

/** The seats left by section ID that the open stream gave so far, and nothing while no stream is open. */
type SeatCounts = ReadonlyMap<string, number>;

const noSeatCounts: SeatCounts = new Map();

/** What to do with the events of a stream, and how long to wait before the next one, which a test controls. */
interface SeatCountsFollower {
  readonly onEvent: (event: SeatCountsEvent) => void;
  readonly onStreamClosed: () => void;
  readonly waitToReopen: (failuresInARow: number) => Promise<void>;
}

/**
 * The seats left while the student looks at this component, as Slot Gate streams them. They stay apart from the list,
 * because a list that was read before an event can arrive after it, and would put the old number back.
 */
export function useSeatCounts(): SeatCounts {
  const client = useSlotGate();
  const queryClient = useQueryClient();
  const isTabShown = useSyncExternalStore(focusManager.subscribe, () => focusManager.isFocused());
  useEffect(() => {
    // Over HTTP/1.1 all tabs share 6 connections to the gateway, so streams of hidden tabs would block every call.
    if (!isTabShown) {
      return;
    }
    const controller = new AbortController();
    const seatCounts = () => queryClient.getQueryData<SeatCounts>(seatCountsKey) ?? noSeatCounts;
    void followSeatCounts(client, controller.signal, {
      onEvent: ({ sections }) => {
        const changed = sections.map(({ sectionId, seatsLeft }) => [sectionId, seatsLeft] as const);
        queryClient.setQueryData<SeatCounts>(seatCountsKey, new Map([...seatCounts(), ...changed]));
      },
      onStreamClosed: () => {
        // The list takes the last numbers over, so that the next list the page reads can replace them.
        const last = seatCounts();
        queryClient.setQueryData<SectionList>(
          sectionsKey,
          (list) => list && { sections: withSeatCounts(list.sections, last) },
        );
        queryClient.setQueryData<SeatCounts>(seatCountsKey, noSeatCounts);
      },
      waitToReopen: (failures) => new Promise((resolve) => setTimeout(resolve, reopenDelayMs(failures, Math.random()))),
    });
    return () => controller.abort();
  }, [client, queryClient, isTabShown]);
  return useQuery<SeatCounts>({ queryKey: seatCountsKey, queryFn: skipToken }).data ?? noSeatCounts;
}

/** The sections with the seats left that the stream gave; a count of a section that is not listed is ignored. */
export function withSeatCounts(sections: readonly Section[], counts: SeatCounts): readonly Section[] {
  return sections.map((section) => ({ ...section, seatsLeft: counts.get(section.sectionId) ?? section.seatsLeft }));
}

/**
 * Follows the seats left until `signal` aborts, and opens the next stream after a wait when one ends or fails. It gives
 * up when Slot Gate has no stream left to give or refuses the student: the page then keeps the list it read.
 */
export async function followSeatCounts(
  client: SlotGateClient,
  signal: AbortSignal,
  { onEvent, onStreamClosed, waitToReopen }: SeatCountsFollower,
): Promise<void> {
  let failures = 0;
  while (!signal.aborted) {
    try {
      for await (const event of client.streamSeatCounts({ signal })) {
        failures = 0;
        onEvent(event);
      }
    } catch (error) {
      if (signal.aborted || !isTransient(error) || isApiError(error, 'SEAT_STREAM_LIMIT_REACHED')) {
        return;
      }
      failures += 1;
    } finally {
      onStreamClosed();
    }
    await waitToReopen(failures);
  }
}

const firstDelayMs = 10_000;
const maxDelayMs = 60_000;

/** A random share of a time that doubles with each failure in a row, so that pages cut off together return apart. */
export function reopenDelayMs(failures: number, randomShare: number): number {
  return randomShare * Math.min(firstDelayMs * 2 ** failures, maxDelayMs);
}
