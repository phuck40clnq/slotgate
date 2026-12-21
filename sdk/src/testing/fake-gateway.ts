import { createServer, type IncomingHttpHeaders, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

/** A request as the fake gateway received it. */
export interface RecordedRequest {
  readonly method: string | undefined;
  readonly path: string | undefined;
  readonly headers: IncomingHttpHeaders;
}

/** How the body ends: in full, cut by a closed connection, or never. */
export type BodyEnding = 'complete' | 'connection-cut' | 'stalled';

/** A response the fake gateway gives, with no header beyond those it lists, not even `Date`. */
export interface CannedResponse {
  readonly status: number;
  readonly contentType: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
  readonly ending: BodyEnding;
}

/** A local HTTP server that stands in for the Slot Gate gateway in SDK tests. */
export interface FakeGateway {
  readonly baseUrl: string;
  readonly requests: readonly RecordedRequest[];
  /** Settles once the first half of a body that does not complete has left the server. */
  readonly partBodySent: Promise<void>;
  /** Settles once the connection of a stalled response has closed. */
  readonly stalledConnectionClosed: Promise<void>;
  close(): Promise<void>;
}

/** Answers the requests in turn with the given responses, and every later request with the last one. */
export async function startFakeGateway(first: CannedResponse, ...later: CannedResponse[]): Promise<FakeGateway> {
  const responses = [first, ...later];
  const requests: RecordedRequest[] = [];
  let markPartBodySent = () => {};
  const partBodySent = new Promise<void>((resolve) => {
    markPartBodySent = resolve;
  });
  let markStalledConnectionClosed = () => {};
  const stalledConnectionClosed = new Promise<void>((resolve) => {
    markStalledConnectionClosed = resolve;
  });
  const server = createServer((request, reply) => {
    const response = responses[Math.min(requests.length, responses.length - 1)] ?? first;
    requests.push({ method: request.method, path: request.url, headers: request.headers });
    // Node adds `Date` by default; a test that needs it sets it, so that the SDK clock sees only chosen times.
    reply.sendDate = false;
    reply.writeHead(response.status, {
      ...response.headers,
      'Content-Type': response.contentType,
      'Content-Length': Buffer.byteLength(response.body),
    });
    if (response.ending === 'stalled') {
      reply.on('close', markStalledConnectionClosed);
    }
    answer(reply, response, markPartBodySent);
  });
  await listen(server);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  return { baseUrl, requests, partBodySent, stalledConnectionClosed, close: () => close(server) };
}

export function json(status: number, body: unknown): CannedResponse {
  return { status, contentType: 'application/json', headers: {}, body: JSON.stringify(body), ending: 'complete' };
}

/** A stream of server-sent events with these lines, exactly as a real one sends them. */
export function eventStream(body: string): CannedResponse {
  return { status: 200, contentType: 'text/event-stream;charset=UTF-8', headers: {}, body, ending: 'complete' };
}

export function text(status: number, body: string): CannedResponse {
  return { status, contentType: 'text/html', headers: {}, body, ending: 'complete' };
}

export function withHeader(name: string, value: string, response: CannedResponse): CannedResponse {
  return { ...response, headers: { ...response.headers, [name]: value } };
}

export function endingWith(ending: BodyEnding, response: CannedResponse): CannedResponse {
  return { ...response, ending };
}

function answer(reply: ServerResponse, response: CannedResponse, markPartBodySent: () => void): void {
  if (response.ending === 'complete') {
    reply.end(response.body);
    return;
  }
  const firstHalf = response.body.slice(0, Math.floor(response.body.length / 2));
  reply.write(firstHalf, () => {
    markPartBodySent();
    if (response.ending === 'connection-cut') {
      reply.socket?.destroy();
    }
  });
}

function listen(server: Server): Promise<void> {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
}

function close(server: Server): Promise<void> {
  // A stalled response keeps its connection open, and close() waits for every connection to end.
  server.closeAllConnections();
  return new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
}
