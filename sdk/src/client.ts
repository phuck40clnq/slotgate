import type { components } from './generated/seat-inventory.ts';
import { type Connection, callJson, type RequestOptions, streamJson } from './http.ts';
import { createServerClock } from './server-clock.ts';

/** One section with its seats left. */
export type Section = components['schemas']['SectionResponse'];

/** Every section, ordered by code. */
export type SectionList = components['schemas']['SectionsResponse'];

/** A seat that a student holds in a section, until `expiresAt` unless the student confirms it. */
export type SeatHold = components['schemas']['SeatHoldResponse'];

/** A current hold of the student, held before its `expiresAt` or confirmed, with the code and title of its section. */
export type StudentHold = components['schemas']['StudentHoldResponse'];

/** The current holds of the student, ordered by section code. */
export type StudentHoldList = components['schemas']['StudentHoldsResponse'];

/** The seats left in some sections: in all of them at the start of a stream, then in those that opened or changed. */
export type SeatCountsEvent = components['schemas']['SeatCountsEvent'];

/** What a school passes to create a client. */
export interface SlotGateClientOptions {
  /** The address of the Slot Gate gateway, such as `https://gateway.example.edu`; a path prefix is kept. */
  readonly baseUrl: string;
  /** Returns a ticket for the student on the page, usually from the school's own server. */
  readonly getTicket: () => Promise<string>;
  /** Returns the local time in milliseconds since the epoch; `Date.now` unless a test passes a fixed clock. */
  readonly now?: () => number;
}

/** The calls a school's page makes to Slot Gate for one student. */
export interface SlotGateClient {
  /**
   * Lists every section with its seats left, ordered by code.
   *
   * @throws {SlotGateApiError} `GATEWAY_401` when the ticket is missing, invalid or expired.
   * @throws {SlotGateApiError} `INTERNAL_ERROR` when the seat inventory fails inside.
   * @throws {SlotGateApiError} `GATEWAY_500` when the gateway fails inside.
   * @throws {SlotGateApiError} `GATEWAY_502` when the gateway cannot connect to the seat inventory.
   * @throws {SlotGateApiError} `GATEWAY_503` when the gateway knows no instance of the seat inventory.
   * @throws {SlotGateApiError} `SERVICE_UNAVAILABLE` when the seat inventory cannot reach its database.
   * @throws {SlotGateApiError} `GATEWAY_504` when the seat inventory does not answer the gateway in time.
   * @throws {SlotGateTransportError} `SDK_NETWORK_FAILURE` when Slot Gate cannot be reached or its answer breaks off.
   * @throws {SlotGateTransportError} `SDK_UNREADABLE_RESPONSE` when the response breaks the contract.
   * @throws The error of `getTicket` when it rejects, and the reason of `signal` when the call is aborted.
   */
  listSections(options?: RequestOptions): Promise<SectionList>;

  /**
   * Streams the seats left as they change, for display only: `reserveSeat` alone decides who gets a seat. The request
   * leaves when the iteration starts. Slot Gate ends a stream after some minutes, and the iteration then ends without
   * an error. Open the next stream after a random wait of a few seconds, so that pages do not all return at once.
   *
   * @throws {SlotGateApiError} `GATEWAY_401` when the ticket is missing, invalid or expired.
   * @throws {SlotGateApiError} `SEAT_STREAM_LIMIT_REACHED` when no more streams may open; do not retry by yourself.
   * @throws {SlotGateApiError} `INTERNAL_ERROR` when the seat inventory fails inside.
   * @throws {SlotGateApiError} `GATEWAY_500` when the gateway fails inside.
   * @throws {SlotGateApiError} `GATEWAY_502` when the gateway cannot connect to the seat inventory.
   * @throws {SlotGateApiError} `GATEWAY_503` when the gateway knows no instance of the seat inventory.
   * @throws {SlotGateApiError} `GATEWAY_504` when the seat inventory does not answer the gateway in time.
   * @throws {SlotGateTransportError} `SDK_NETWORK_FAILURE` when Slot Gate cannot be reached, or the stream breaks off
   *   or falls silent.
   * @throws {SlotGateTransportError} `SDK_UNREADABLE_RESPONSE` when the response or an event breaks the contract.
   * @throws The error of `getTicket` when it rejects, and the reason of `signal` when the call is aborted.
   */
  streamSeatCounts(options?: RequestOptions): AsyncIterable<SeatCountsEvent>;

  /**
   * Holds one seat in a section for the student of the ticket. While the student holds or has confirmed a seat in
   * the section, calling again returns that hold, also after a lost answer, so a retry never holds a second seat.
   *
   * @throws {SlotGateApiError} `INVALID_REQUEST` when `sectionId` is not a UUID.
   * @throws {SlotGateApiError} `GATEWAY_401` when the ticket is missing, invalid or expired.
   * @throws {SlotGateApiError} `SECTION_NOT_FOUND` when no section has this ID.
   * @throws {SlotGateApiError} `SECTION_FULL` when the section has no seats left.
   * @throws {SlotGateApiError} `INTERNAL_ERROR` when the seat inventory fails inside.
   * @throws {SlotGateApiError} `GATEWAY_500` when the gateway fails inside.
   * @throws {SlotGateApiError} `GATEWAY_502` when the gateway cannot connect to the seat inventory.
   * @throws {SlotGateApiError} `GATEWAY_503` when the gateway knows no instance of the seat inventory.
   * @throws {SlotGateApiError} `SERVICE_UNAVAILABLE` when the seat inventory cannot reach its database.
   * @throws {SlotGateApiError} `GATEWAY_504` when the seat inventory does not answer the gateway in time.
   * @throws {SlotGateTransportError} `SDK_NETWORK_FAILURE` when Slot Gate cannot be reached or its answer breaks off.
   * @throws {SlotGateTransportError} `SDK_UNREADABLE_RESPONSE` when the response breaks the contract.
   * @throws The error of `getTicket` when it rejects, and the reason of `signal` when the call is aborted.
   */
  reserveSeat(sectionId: string, options?: RequestOptions): Promise<SeatHold>;

  /**
   * Confirms a hold of the student of the ticket before its `expiresAt`, so that the hold keeps its seat and no
   * longer expires. Calling again returns the confirmed hold, also after a lost answer.
   *
   * @throws {SlotGateApiError} `INVALID_REQUEST` when `sectionId` or `holdId` is not a UUID.
   * @throws {SlotGateApiError} `GATEWAY_401` when the ticket is missing, invalid or expired.
   * @throws {SlotGateApiError} `HOLD_NOT_FOUND` when the student has no hold with this ID in the section.
   * @throws {SlotGateApiError} `HOLD_EXPIRED` when the hold expired before it was confirmed.
   * @throws {SlotGateApiError} `INTERNAL_ERROR` when the seat inventory fails inside.
   * @throws {SlotGateApiError} `GATEWAY_500` when the gateway fails inside.
   * @throws {SlotGateApiError} `GATEWAY_502` when the gateway cannot connect to the seat inventory.
   * @throws {SlotGateApiError} `GATEWAY_503` when the gateway knows no instance of the seat inventory.
   * @throws {SlotGateApiError} `SERVICE_UNAVAILABLE` when the seat inventory cannot reach its database.
   * @throws {SlotGateApiError} `GATEWAY_504` when the seat inventory does not answer the gateway in time.
   * @throws {SlotGateTransportError} `SDK_NETWORK_FAILURE` when Slot Gate cannot be reached or its answer breaks off.
   * @throws {SlotGateTransportError} `SDK_UNREADABLE_RESPONSE` when the response breaks the contract.
   * @throws The error of `getTicket` when it rejects, and the reason of `signal` when the call is aborted.
   */
  confirmSeatHold(sectionId: string, holdId: string, options?: RequestOptions): Promise<SeatHold>;

  /**
   * Lists the current holds of the student of the ticket, ordered by section code. A held hold leaves the list once
   * its `expiresAt` passes, since it can no longer be confirmed.
   *
   * @throws {SlotGateApiError} `INVALID_REQUEST` when the subject of the ticket is not a UUID.
   * @throws {SlotGateApiError} `GATEWAY_401` when the ticket is missing, invalid or expired.
   * @throws {SlotGateApiError} `INTERNAL_ERROR` when the seat inventory fails inside.
   * @throws {SlotGateApiError} `GATEWAY_500` when the gateway fails inside.
   * @throws {SlotGateApiError} `GATEWAY_502` when the gateway cannot connect to the seat inventory.
   * @throws {SlotGateApiError} `GATEWAY_503` when the gateway knows no instance of the seat inventory.
   * @throws {SlotGateApiError} `SERVICE_UNAVAILABLE` when the seat inventory cannot reach its database.
   * @throws {SlotGateApiError} `GATEWAY_504` when the seat inventory does not answer the gateway in time.
   * @throws {SlotGateTransportError} `SDK_NETWORK_FAILURE` when Slot Gate cannot be reached or its answer breaks off.
   * @throws {SlotGateTransportError} `SDK_UNREADABLE_RESPONSE` when the response breaks the contract.
   * @throws The error of `getTicket` when it rejects, and the reason of `signal` when the call is aborted.
   */
  listStudentHolds(options?: RequestOptions): Promise<StudentHoldList>;

  /**
   * Estimates the time of Slot Gate now, to count down to `expiresAt`. It follows the `Date` header of the last
   * answer that came from behind the gateway, and the local clock before any did.
   */
  serverNow(): Date;
}

/**
 * Creates a client that calls Slot Gate from the browser with the student's ticket.
 *
 * @throws {TypeError} When `baseUrl` is not an `http` or `https` address.
 */
export function createSlotGateClient(options: SlotGateClientOptions): SlotGateClient {
  const connection: Connection = {
    baseUrl: toBaseUrl(options.baseUrl),
    getTicket: options.getTicket,
    serverClock: createServerClock(options.now ?? Date.now),
  };
  return {
    listSections: (requestOptions = {}) => callJson(connection, 'GET', 'api/seat-inventory/sections', requestOptions),
    streamSeatCounts: (requestOptions = {}) =>
      streamJson(connection, 'api/seat-inventory/seat-counts', 'seat-counts', requestOptions),
    reserveSeat: (sectionId, requestOptions = {}) =>
      callJson(
        connection,
        'POST',
        `api/seat-inventory/sections/${encodeURIComponent(sectionId)}/holds`,
        requestOptions,
      ),
    confirmSeatHold: (sectionId, holdId, requestOptions = {}) =>
      callJson(
        connection,
        'POST',
        `api/seat-inventory/sections/${encodeURIComponent(sectionId)}/holds/${encodeURIComponent(holdId)}/confirmation`,
        requestOptions,
      ),
    listStudentHolds: (requestOptions = {}) =>
      callJson(connection, 'GET', 'api/seat-inventory/me/holds', requestOptions),
    serverNow: () => connection.serverClock.now(),
  };
}

function toBaseUrl(address: string): URL {
  const url = new URL(address);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new TypeError(`Slot Gate base URL must use http or https, not ${url.protocol}`);
  }
  // A trailing slash makes the paths of the calls resolve below any path prefix of the gateway.
  url.pathname = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;
  return url;
}
