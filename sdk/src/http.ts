import { type ErrorResponse, SlotGateApiError, SlotGateTransportError } from './errors.ts';
import { readEvents } from './event-stream.ts';
import type { ServerClock } from './server-clock.ts';

/** Where Slot Gate is, how to get a ticket for the student on the page, and the clock its answers set. */
export interface Connection {
  readonly baseUrl: URL;
  readonly getTicket: () => Promise<string>;
  readonly serverClock: ServerClock;
}

/** Options a school passes to any call. */
export interface RequestOptions {
  readonly signal?: AbortSignal;
}

// Slot Gate sends at least a comment line every 15 seconds, so three missed ones mean that the connection is lost.
const streamSilenceLimitMs = 45_000;

/** Calls Slot Gate without a request body and returns the JSON of a successful answer. */
export async function callJson<T>(
  connection: Connection,
  method: 'GET' | 'POST',
  path: string,
  options: RequestOptions,
): Promise<T> {
  const response = await request(connection, { method, path, accept: 'application/json' }, options);
  // The contract fixes the shape of a success body; the SDK does not check it a second time.
  return (await readJson(response, options.signal)) as T;
}

/** Opens a stream of server-sent events and gives the JSON of each event with this name, until Slot Gate ends it. */
export async function* streamJson<T>(
  connection: Connection,
  path: string,
  eventName: string,
  options: RequestOptions,
): AsyncGenerator<T> {
  const response = await request(connection, { method: 'GET', path, accept: 'text/event-stream' }, options);
  const body = await eventStreamOf(response);
  try {
    for await (const { name, data } of readEvents(body, streamSilenceLimitMs)) {
      if (name === eventName) {
        yield parseEventData(data, response.status) as T;
      }
    }
  } catch (error) {
    if (options.signal?.aborted || error instanceof SlotGateTransportError) {
      throw error;
    }
    throw new SlotGateTransportError('SDK_NETWORK_FAILURE', `The stream of Slot Gate broke off at ${response.url}`, {
      status: response.status,
      cause: error,
    });
  }
}

interface Call {
  readonly method: 'GET' | 'POST';
  readonly path: string;
  readonly accept: string;
}

/** Sends one call with the ticket of the student, and returns only a successful answer. */
async function request(connection: Connection, call: Call, options: RequestOptions): Promise<Response> {
  const ticket = await connection.getTicket();
  const response = await send(new URL(call.path, connection.baseUrl), {
    method: call.method,
    headers: { Accept: call.accept, Authorization: `Bearer ${ticket}` },
    credentials: 'omit',
    signal: options.signal,
  });
  connection.serverClock.observe(response);
  if (!response.ok) {
    throw toApiError(response.status, await readJson(response, options.signal));
  }
  return response;
}

async function send(url: URL, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    if (init.signal?.aborted) {
      throw error;
    }
    throw new SlotGateTransportError('SDK_NETWORK_FAILURE', `Slot Gate could not be reached at ${url.origin}`, {
      cause: error,
    });
  }
}

export async function readJson(response: Response, signal: AbortSignal | undefined): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }
    // Only a body that arrived whole can fail to parse; any other failure means the connection broke.
    if (error instanceof SyntaxError) {
      throw new SlotGateTransportError(
        'SDK_UNREADABLE_RESPONSE',
        `Slot Gate answered ${response.status} without JSON`,
        {
          status: response.status,
          cause: error,
        },
      );
    }
    throw new SlotGateTransportError('SDK_NETWORK_FAILURE', `The answer of Slot Gate broke off at ${response.url}`, {
      status: response.status,
      cause: error,
    });
  }
}

/** The body of a stream; any other content, such as a page of a proxy, would read as a stream without events. */
async function eventStreamOf(response: Response): Promise<ReadableStream<Uint8Array>> {
  const isEventStream = response.headers.get('Content-Type')?.startsWith('text/event-stream') === true;
  if (!isEventStream || response.body === null) {
    // An unread body would keep its connection open.
    await response.body?.cancel();
    throw new SlotGateTransportError(
      'SDK_UNREADABLE_RESPONSE',
      `Slot Gate answered ${response.status} without events`,
      {
        status: response.status,
      },
    );
  }
  return response.body;
}

function parseEventData(data: string, status: number): unknown {
  try {
    return JSON.parse(data);
  } catch (error) {
    throw new SlotGateTransportError('SDK_UNREADABLE_RESPONSE', 'Slot Gate sent an event without JSON', {
      status,
      cause: error,
    });
  }
}

function toApiError(status: number, body: unknown): Error {
  if (!isErrorResponse(body)) {
    return new SlotGateTransportError(
      'SDK_UNREADABLE_RESPONSE',
      `Slot Gate answered ${status} outside its error contract`,
      {
        status,
      },
    );
  }
  return new SlotGateApiError(status, body);
}

function isErrorResponse(body: unknown): body is ErrorResponse {
  if (typeof body !== 'object' || body === null) {
    return false;
  }
  const fields = body as Record<string, unknown>;
  return typeof fields.code === 'string' && typeof fields.message === 'string' && typeof fields.traceId === 'string';
}
