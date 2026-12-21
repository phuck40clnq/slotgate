import { type SeatCountsEvent, SlotGateApiError, SlotGateTransportError } from '@slotgate/sdk';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SectionListPage } from '../pages/sections/section-list-page.tsx';
import { FakeSlotGateClient } from '../testing/fake-slot-gate-client.ts';
import {
  aHold,
  anErrorBody,
  aSeatCountsEvent,
  aSection,
  aStudentHold,
  sectionList,
  studentHoldList,
} from '../testing/fixtures.ts';
import { renderPage } from '../testing/render-page.tsx';
import { followSeatCounts, reopenDelayMs } from './seat-counts.ts';

const networkFailure = new SlotGateTransportError('SDK_NETWORK_FAILURE', 'Simulated', {});

/** Follows the streams of `client` and records what happens, until as many streams have closed as `closings`. */
async function followUntil(client: FakeSlotGateClient, closings: number) {
  const controller = new AbortController();
  const events: SeatCountsEvent[] = [];
  const waits: number[] = [];
  let closed = 0;
  await followSeatCounts(client, controller.signal, {
    onEvent: (event) => events.push(event),
    onStreamClosed: () => {
      closed += 1;
    },
    waitToReopen: async (failures) => {
      waits.push(failures);
      if (closed === closings) {
        controller.abort();
      }
    },
  });
  return { events, waits, closed };
}

describe('followSeatCounts', () => {
  it('opens the next stream after a wait when Slot Gate ends one', async () => {
    const client = new FakeSlotGateClient();
    const [first, second] = [client.opensSeatStream(), client.opensSeatStream()];
    first.write(aSeatCountsEvent(42));
    first.close();
    second.write(aSeatCountsEvent(41));
    second.close();

    expect(await followUntil(client, 2)).toEqual({
      events: [aSeatCountsEvent(42), aSeatCountsEvent(41)],
      waits: [0, 0],
      closed: 2,
    });
  });

  it('counts the failures in a row, and starts again after a stream that gave an event', async () => {
    const client = new FakeSlotGateClient();
    client.opensSeatStream().abort(networkFailure);
    client.opensSeatStream().abort(new SlotGateApiError(503, anErrorBody('GATEWAY_503')));
    const working = client.opensSeatStream();
    working.write(aSeatCountsEvent(42));
    working.close();

    expect((await followUntil(client, 3)).waits).toEqual([1, 2, 0]);
  });

  it.each([
    ['no stream is left to give', new SlotGateApiError(503, anErrorBody('SEAT_STREAM_LIMIT_REACHED'))],
    ['the ticket is refused', new SlotGateApiError(401, anErrorBody('GATEWAY_401'))],
    ['the answer breaks the contract', new SlotGateTransportError('SDK_UNREADABLE_RESPONSE', 'Simulated', {})],
  ])('gives up without a wait when %s', async (_case, error) => {
    const client = new FakeSlotGateClient();
    client.opensSeatStream().abort(error);

    expect(await followUntil(client, 1)).toEqual({ events: [], waits: [], closed: 1 });
  });
});

describe('reopenDelayMs', () => {
  it.each([
    [0, 0.5, 5000],
    [0, 0, 0],
    [1, 0.5, 10_000],
    [2, 0.5, 20_000],
    [3, 1, 60_000],
    [30, 1, 60_000],
  ])('after %i failures in a row, a random share of %f gives %i ms', (failures, randomShare, delayMs) => {
    expect(reopenDelayMs(failures, randomShare)).toBe(delayMs);
  });
});

describe('useSeatCounts, on the section list', () => {
  const otherSectionId = '7a2d3c0f-4e5b-4d9f-8b62-3f8e1c7d5a24';

  afterEach(() => vi.restoreAllMocks());

  /** Hides or shows the tab, as a browser does when the student changes to another tab and back. */
  function turnTab(visibility: DocumentVisibilityState): void {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visibility);
    fireEvent(document, new Event('visibilitychange', { bubbles: true }));
  }

  /** A client with one section of 42 seats left, whose student has chosen none. */
  function aClientWithOneSection(): FakeSlotGateClient {
    const client = new FakeSlotGateClient();
    client.listsStudentHolds(studentHoldList());
    client.listsSections(sectionList(aSection({ seatsLeft: 42 })));
    return client;
  }

  it('shows the seats left that the stream gives, without reading the list again', async () => {
    const client = aClientWithOneSection();
    const stream = client.opensSeatStream();
    renderPage(<SectionListPage />, { client });
    await screen.findByRole('cell', { name: '42' });

    stream.write(aSeatCountsEvent(0));

    expect(await screen.findByRole('cell', { name: 'Hết chỗ' })).toBeDefined();
  });

  it('keeps the seats left of a section that a later event does not name', async () => {
    const client = new FakeSlotGateClient();
    client.listsStudentHolds(studentHoldList());
    const otherSection = aSection({ sectionId: otherSectionId, seatsLeft: 30 });
    client.listsSections(sectionList(aSection({ seatsLeft: 42 }), otherSection));
    const stream = client.opensSeatStream();
    renderPage(<SectionListPage />, { client });
    await screen.findByRole('cell', { name: '42' });

    stream.write(aSeatCountsEvent(7));
    stream.write(aSeatCountsEvent(5, otherSectionId));

    expect(await screen.findByRole('cell', { name: '5' })).toBeDefined();
    expect(screen.getByRole('cell', { name: '7' })).toBeDefined();
  });

  it('ignores a section that the list does not hold', async () => {
    const client = aClientWithOneSection();
    const stream = client.opensSeatStream();
    renderPage(<SectionListPage />, { client });
    await screen.findByRole('cell', { name: '42' });

    stream.write(aSeatCountsEvent(5, otherSectionId));
    stream.write(aSeatCountsEvent(7));

    expect(await screen.findByRole('cell', { name: '7' })).toBeDefined();
    expect(screen.queryByRole('cell', { name: '5' })).toBeNull();
    expect(screen.getAllByRole('button', { name: /^Giữ chỗ/ })).toHaveLength(1);
  });

  it('does not put back the older number of a list that arrives after an event', async () => {
    const client = aClientWithOneSection();
    const stream = client.opensSeatStream();
    client.listsStudentHolds(studentHoldList());
    client.listsSections(sectionList(aSection({ seatsLeft: 42, title: 'Tên mới' })));
    renderPage(<SectionListPage />, { client });
    await screen.findByRole('cell', { name: '42' });
    stream.write(aSeatCountsEvent(7));
    await screen.findByRole('cell', { name: '7' });

    fireEvent(window, new Event('visibilitychange'));

    await screen.findByRole('cell', { name: 'Tên mới' });
    expect(screen.getByRole('cell', { name: '7' })).toBeDefined();
  });

  it('keeps the last numbers of a stream that ended, until the page reads the list again', async () => {
    const client = aClientWithOneSection();
    const stream = client.opensSeatStream();
    client.listsStudentHolds(studentHoldList());
    client.listsSections(sectionList(aSection({ seatsLeft: 6 })));
    renderPage(<SectionListPage />, { client });
    await screen.findByRole('cell', { name: '42' });
    stream.write(aSeatCountsEvent(7));
    await screen.findByRole('cell', { name: '7' });

    stream.close();

    await waitFor(() => expect(client.openSeatStreams).toBe(0));
    expect(screen.getByRole('cell', { name: '7' })).toBeDefined();
    fireEvent(window, new Event('visibilitychange'));
    expect(await screen.findByRole('cell', { name: '6' })).toBeDefined();
  });

  it('still lists the sections, holds a seat and counts it when no stream is left to give', async () => {
    const client = aClientWithOneSection();
    client.opensSeatStream().abort(new SlotGateApiError(503, anErrorBody('SEAT_STREAM_LIMIT_REACHED')));
    client.holdsSeat(aHold());
    client.listsStudentHolds(studentHoldList(aStudentHold()));
    renderPage(<SectionListPage />, { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Giữ chỗ lớp SIM101 1' }));

    expect(await screen.findByRole('cell', { name: '41' })).toBeDefined();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('closes its stream while the tab is hidden, and opens the next one when the student returns', async () => {
    const client = aClientWithOneSection();
    const [first, second] = [client.opensSeatStream(), client.opensSeatStream()];
    client.listsStudentHolds(studentHoldList());
    client.listsSections(sectionList(aSection({ seatsLeft: 42 })));
    renderPage(<SectionListPage />, { client });
    await screen.findByRole('cell', { name: '42' });
    first.write(aSeatCountsEvent(7));
    await screen.findByRole('cell', { name: '7' });

    turnTab('hidden');

    await waitFor(() => expect(client.openSeatStreams).toBe(0));
    expect(screen.getByRole('cell', { name: '7' })).toBeDefined();
    turnTab('visible');
    await waitFor(() => expect(client.openSeatStreams).toBe(1));
    second.write(aSeatCountsEvent(5));
    expect(await screen.findByRole('cell', { name: '5' })).toBeDefined();
  });

  it('opens no stream in a tab that opens in the background', async () => {
    turnTab('hidden');
    const client = aClientWithOneSection();
    renderPage(<SectionListPage />, { client });

    await screen.findByRole('cell', { name: '42' });

    expect(client.openSeatStreams).toBe(0);
  });

  it('closes its stream when the student leaves the page', async () => {
    const client = aClientWithOneSection();
    const { unmount } = renderPage(<SectionListPage />, { client });
    await waitFor(() => expect(client.openSeatStreams).toBe(1));

    unmount();

    await waitFor(() => expect(client.openSeatStreams).toBe(0));
  });
});
