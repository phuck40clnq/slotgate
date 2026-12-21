import { describe, expect, it, onTestFinished } from 'vitest';
import { createSlotGateClient, type SeatCountsEvent, type SlotGateClient } from './client.ts';
import { SlotGateApiError, SlotGateTransportError } from './errors.ts';
import {
  type CannedResponse,
  endingWith,
  eventStream,
  type FakeGateway,
  json,
  startFakeGateway,
  text,
  withHeader,
} from './testing/fake-gateway.ts';
import {
  aConfirmedSeatHold,
  anErrorBody,
  aSeatCountsEvent,
  aSeatHold,
  aSectionList,
  aStudentHoldList,
  holdId,
  sectionId,
} from './testing/fixtures.ts';

const getTicket = async () => 'ticket-1';

async function gatewayAnswering(first: CannedResponse, ...later: CannedResponse[]): Promise<FakeGateway> {
  const gateway = await startFakeGateway(first, ...later);
  onTestFinished(() => gateway.close());
  return gateway;
}

describe('listSections', () => {
  it('returns the sections the gateway lists', async () => {
    const gateway = await gatewayAnswering(json(200, aSectionList()));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const sections = await client.listSections();

    expect(sections).toEqual(aSectionList());
  });

  it('sends the ticket as a bearer token to the path of the gateway', async () => {
    const gateway = await gatewayAnswering(json(200, aSectionList()));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    await client.listSections();

    expect(gateway.requests).toMatchObject([
      { method: 'GET', path: '/api/seat-inventory/sections', headers: { authorization: 'Bearer ticket-1' } },
    ]);
  });

  it('never sends the identity header that only the gateway sets', async () => {
    const gateway = await gatewayAnswering(json(200, aSectionList()));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    await client.listSections();

    expect(gateway.requests[0]?.headers).not.toHaveProperty('x-internal-user-id');
  });

  it('keeps the path prefix of the base URL', async () => {
    const gateway = await gatewayAnswering(json(200, aSectionList()));
    const client = createSlotGateClient({ baseUrl: `${gateway.baseUrl}/slot-gate`, getTicket });

    await client.listSections();

    expect(gateway.requests).toMatchObject([{ path: '/slot-gate/api/seat-inventory/sections' }]);
  });

  it('rejects with the status, code and trace of an error response', async () => {
    const gateway = await gatewayAnswering(json(401, anErrorBody('GATEWAY_401')));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const failure = client.listSections();

    await expect(failure).rejects.toBeInstanceOf(SlotGateApiError);
    await expect(failure).rejects.toMatchObject({ status: 401, code: 'GATEWAY_401', traceId: 'trace-1' });
  });

  it.each([
    ['an error page that is not JSON', text(502, '<h1>Bad gateway</h1>'), 502],
    ['a JSON error without the fields of the error contract', json(500, { error: 'boom' }), 500],
    ['an error body that is JSON null', json(503, null), 503],
    ['a success body that is not JSON', text(200, 'ok'), 200],
  ])('rejects %s as unreadable', async (_case, response, status) => {
    const gateway = await gatewayAnswering(response);
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const failure = client.listSections();

    await expect(failure).rejects.toBeInstanceOf(SlotGateTransportError);
    await expect(failure).rejects.toMatchObject({ code: 'SDK_UNREADABLE_RESPONSE', status });
  });

  it('rejects with a network failure when nothing answers at the base URL', async () => {
    const gateway = await startFakeGateway(json(200, aSectionList()));
    await gateway.close();
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const failure = client.listSections();

    await expect(failure).rejects.toBeInstanceOf(SlotGateTransportError);
    await expect(failure).rejects.toMatchObject({ code: 'SDK_NETWORK_FAILURE', status: undefined });
  });

  it('rejects with a network failure when the connection closes in the middle of the body', async () => {
    const gateway = await gatewayAnswering(endingWith('connection-cut', json(200, aSectionList())));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const failure = client.listSections();

    await expect(failure).rejects.toBeInstanceOf(SlotGateTransportError);
    await expect(failure).rejects.toMatchObject({ code: 'SDK_NETWORK_FAILURE', status: 200 });
  });

  it('lets an aborted call reject with the reason of its signal', async () => {
    const gateway = await gatewayAnswering(json(200, aSectionList()));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const failure = client.listSections({ signal: AbortSignal.abort() });

    await expect(failure).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('lets a call aborted while the gateway is still answering reject with the reason of its signal', async () => {
    const gateway = await gatewayAnswering(endingWith('stalled', json(200, aSectionList())));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });
    const controller = new AbortController();
    const failure = client.listSections({ signal: controller.signal });
    await gateway.partBodySent;

    controller.abort();

    await expect(failure).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('lets a failing getTicket reject with its own error', async () => {
    const gateway = await gatewayAnswering(json(200, aSectionList()));
    const client = createSlotGateClient({
      baseUrl: gateway.baseUrl,
      getTicket: async () => Promise.reject(new Error('The school server is down')),
    });

    const failure = client.listSections();

    await expect(failure).rejects.toThrow('The school server is down');
  });
});

describe('createSlotGateClient', () => {
  it('rejects a base URL that is not http or https', () => {
    const create = () => createSlotGateClient({ baseUrl: 'ftp://gateway.example.edu', getTicket });

    expect(create).toThrow(TypeError);
  });
});

describe('reserveSeat', () => {
  it.each([201, 200])('returns the hold that the gateway answers with %i', async (status) => {
    const gateway = await gatewayAnswering(json(status, aSeatHold()));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const hold = await client.reserveSeat(sectionId);

    expect(hold).toEqual(aSeatHold());
  });

  it('posts the ticket to the holds of the section', async () => {
    const gateway = await gatewayAnswering(json(201, aSeatHold()));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    await client.reserveSeat(sectionId);

    expect(gateway.requests).toMatchObject([
      {
        method: 'POST',
        path: `/api/seat-inventory/sections/${sectionId}/holds`,
        headers: { authorization: 'Bearer ticket-1' },
      },
    ]);
  });

  it('keeps a section ID inside its own path segment', async () => {
    const gateway = await gatewayAnswering(json(201, aSeatHold()));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    await client.reserveSeat('../sections');

    expect(gateway.requests).toMatchObject([{ path: '/api/seat-inventory/sections/..%2Fsections/holds' }]);
  });

  it('rejects with the code of a section that has no seats left', async () => {
    const gateway = await gatewayAnswering(json(409, anErrorBody('SECTION_FULL')));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const holding = client.reserveSeat(sectionId);

    await expect(holding).rejects.toMatchObject({ status: 409, code: 'SECTION_FULL' });
  });
});

describe('streamSeatCounts', () => {
  /** An event with the seats left in one section, as Slot Gate writes it. */
  const seatCounts = (seatsLeft: number) =>
    `event: seat-counts\ndata: ${JSON.stringify(aSeatCountsEvent(seatsLeft))}\n\n`;

  async function eventsOf(client: SlotGateClient): Promise<SeatCountsEvent[]> {
    const events: SeatCountsEvent[] = [];
    for await (const event of client.streamSeatCounts()) {
      events.push(event);
    }
    return events;
  }

  it('gives each event in turn and ends when Slot Gate ends the stream', async () => {
    const gateway = await gatewayAnswering(eventStream(`${seatCounts(42)}: keep-alive\n\n${seatCounts(41)}`));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    expect(await eventsOf(client)).toEqual([aSeatCountsEvent(42), aSeatCountsEvent(41)]);
  });

  it('asks the gateway for an event stream with the ticket', async () => {
    const gateway = await gatewayAnswering(eventStream(seatCounts(42)));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    await eventsOf(client);

    expect(gateway.requests).toMatchObject([
      {
        method: 'GET',
        path: '/api/seat-inventory/seat-counts',
        headers: { accept: 'text/event-stream', authorization: 'Bearer ticket-1' },
      },
    ]);
  });

  it('ignores an event with a name it does not know', async () => {
    const gateway = await gatewayAnswering(eventStream(`event: other\ndata: not JSON\n\n${seatCounts(41)}`));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    expect(await eventsOf(client)).toEqual([aSeatCountsEvent(41)]);
  });

  it('rejects with the code of a stream above the limit', async () => {
    const gateway = await gatewayAnswering(json(503, anErrorBody('SEAT_STREAM_LIMIT_REACHED')));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    await expect(eventsOf(client)).rejects.toMatchObject({ status: 503, code: 'SEAT_STREAM_LIMIT_REACHED' });
  });

  it.each([
    ['an answer that is not an event stream', json(200, aSectionList())],
    ['an event without JSON', eventStream('event: seat-counts\ndata: {\n\n')],
  ])('rejects %s as unreadable', async (_case, answer) => {
    const gateway = await gatewayAnswering(answer);
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const reading = eventsOf(client);

    await expect(reading).rejects.toBeInstanceOf(SlotGateTransportError);
    await expect(reading).rejects.toMatchObject({ code: 'SDK_UNREADABLE_RESPONSE', status: 200 });
  });

  it('closes the connection of an answer that is not an event stream', async () => {
    const gateway = await gatewayAnswering(endingWith('stalled', json(200, aSectionList())));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    await expect(eventsOf(client)).rejects.toMatchObject({ code: 'SDK_UNREADABLE_RESPONSE' });

    await expect(gateway.stalledConnectionClosed).resolves.toBeUndefined();
  });

  it('gives the events before the connection breaks, then rejects as a network failure', async () => {
    // The gateway cuts a body in the middle, which here is between the two events.
    const gateway = await gatewayAnswering(
      endingWith('connection-cut', eventStream(`${seatCounts(42)}${seatCounts(41)}`)),
    );
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });
    const events = client.streamSeatCounts()[Symbol.asyncIterator]();

    expect(await events.next()).toEqual({ done: false, value: aSeatCountsEvent(42) });
    await expect(events.next()).rejects.toMatchObject({ code: 'SDK_NETWORK_FAILURE', status: 200 });
  });

  it('rejects with the reason of an aborted signal while the stream is open', async () => {
    const gateway = await gatewayAnswering(endingWith('stalled', eventStream(`${seatCounts(42)}${seatCounts(41)}`)));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });
    const controller = new AbortController();
    const events = client.streamSeatCounts({ signal: controller.signal })[Symbol.asyncIterator]();
    await events.next();

    const next = events.next();
    controller.abort();

    await expect(next).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('confirmSeatHold', () => {
  it('returns the confirmed hold that the gateway answers', async () => {
    const gateway = await gatewayAnswering(json(200, aConfirmedSeatHold()));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const hold = await client.confirmSeatHold(sectionId, holdId);

    expect(hold).toEqual(aConfirmedSeatHold());
  });

  it('posts the ticket to the confirmation of the hold', async () => {
    const gateway = await gatewayAnswering(json(200, aConfirmedSeatHold()));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    await client.confirmSeatHold(sectionId, holdId);

    expect(gateway.requests).toMatchObject([
      {
        method: 'POST',
        path: `/api/seat-inventory/sections/${sectionId}/holds/${holdId}/confirmation`,
        headers: { authorization: 'Bearer ticket-1' },
      },
    ]);
  });

  it('keeps each ID inside its own path segment', async () => {
    const gateway = await gatewayAnswering(json(200, aConfirmedSeatHold()));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    await client.confirmSeatHold('../sections', '../holds');

    expect(gateway.requests).toMatchObject([
      { path: '/api/seat-inventory/sections/..%2Fsections/holds/..%2Fholds/confirmation' },
    ]);
  });

  it.each([
    [404, 'HOLD_NOT_FOUND'],
    [409, 'HOLD_EXPIRED'],
  ])('rejects with the status %i and the code %s of a hold that cannot be confirmed', async (status, code) => {
    const gateway = await gatewayAnswering(json(status, anErrorBody(code)));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const confirming = client.confirmSeatHold(sectionId, holdId);

    await expect(confirming).rejects.toMatchObject({ status, code });
  });
});

describe('listStudentHolds', () => {
  it('returns the holds that the gateway lists', async () => {
    const gateway = await gatewayAnswering(json(200, aStudentHoldList()));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const holds = await client.listStudentHolds();

    expect(holds).toEqual(aStudentHoldList());
  });

  it('asks for the holds of the student of the ticket', async () => {
    const gateway = await gatewayAnswering(json(200, aStudentHoldList()));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    await client.listStudentHolds();

    expect(gateway.requests).toMatchObject([
      { method: 'GET', path: '/api/seat-inventory/me/holds', headers: { authorization: 'Bearer ticket-1' } },
    ]);
  });
});

describe('serverNow', () => {
  const now = () => Date.parse('2026-11-27T10:00:00.000Z');
  const date = 'Fri, 27 Nov 2026 10:00:30 GMT';

  it('follows the Date of an answer from behind the gateway', async () => {
    const gateway = await gatewayAnswering(withHeader('Date', date, json(200, aSectionList())));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket, now });

    await client.listSections();

    expect(client.serverNow().toISOString()).toBe('2026-11-27T10:00:31.000Z');
  });

  it('also learns from an error that the seat inventory answers', async () => {
    const gateway = await gatewayAnswering(withHeader('Date', date, json(409, anErrorBody('SECTION_FULL'))));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket, now });

    await Promise.allSettled([client.reserveSeat(sectionId)]);

    expect(client.serverNow().toISOString()).toBe('2026-11-27T10:00:31.000Z');
  });

  it('keeps its estimate after an answer that the gateway makes itself, without a Date', async () => {
    const gateway = await gatewayAnswering(
      withHeader('Date', date, json(200, aSectionList())),
      json(401, anErrorBody('GATEWAY_401')),
    );
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket, now });
    await client.listSections();

    await Promise.allSettled([client.listSections()]);

    expect(client.serverNow().toISOString()).toBe('2026-11-27T10:00:31.000Z');
  });
});
