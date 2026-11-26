import type { components } from './generated/seat-inventory.ts';
import { type Connection, getJson, type RequestOptions } from './http.ts';

/** One section with its seats left. */
export type Section = components['schemas']['SectionResponse'];

/** Every section, ordered by code. */
export type SectionList = components['schemas']['SectionsResponse'];

/** What a school passes to create a client. */
export interface SlotGateClientOptions {
  /** The address of the Slot Gate gateway, such as `https://gateway.example.edu`; a path prefix is kept. */
  readonly baseUrl: string;
  /** Returns a ticket for the student on the page, usually from the school's own server. */
  readonly getTicket: () => Promise<string>;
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
   * @throws {SlotGateApiError} `GATEWAY_504` when the seat inventory does not answer the gateway in time.
   * @throws {SlotGateTransportError} `SDK_NETWORK_FAILURE` when Slot Gate cannot be reached or its answer breaks off.
   * @throws {SlotGateTransportError} `SDK_UNREADABLE_RESPONSE` when the response breaks the contract.
   * @throws The error of `getTicket` when it rejects, and the reason of `signal` when the call is aborted.
   */
  listSections(options?: RequestOptions): Promise<SectionList>;
}

/**
 * Creates a client that calls Slot Gate from the browser with the student's ticket.
 *
 * @throws {TypeError} When `baseUrl` is not an `http` or `https` address.
 */
export function createSlotGateClient(options: SlotGateClientOptions): SlotGateClient {
  const connection: Connection = { baseUrl: toBaseUrl(options.baseUrl), getTicket: options.getTicket };
  return {
    listSections: (requestOptions = {}) => getJson(connection, 'api/seat-inventory/sections', requestOptions),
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
