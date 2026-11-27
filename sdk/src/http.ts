import { type ErrorResponse, SlotGateApiError, SlotGateTransportError } from './errors.ts';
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

/** Calls Slot Gate without a request body and returns the JSON of a successful answer. */
export async function callJson<T>(
  connection: Connection,
  method: 'GET' | 'POST',
  path: string,
  options: RequestOptions,
): Promise<T> {
  const ticket = await connection.getTicket();
  const response = await send(new URL(path, connection.baseUrl), {
    method,
    headers: { Accept: 'application/json', Authorization: `Bearer ${ticket}` },
    credentials: 'omit',
    signal: options.signal,
  });
  connection.serverClock.observe(response);
  const body = await readJson(response, options.signal);
  if (!response.ok) {
    throw toApiError(response.status, body);
  }
  // The contract fixes the shape of a success body; the SDK does not check it a second time.
  return body as T;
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
