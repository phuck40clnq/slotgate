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

/** The one response the fake gateway gives to every request. */
export interface CannedResponse {
  readonly status: number;
  readonly contentType: string;
  readonly body: string;
  readonly ending: BodyEnding;
}

/** A local HTTP server that stands in for the Slot Gate gateway in SDK tests. */
export interface FakeGateway {
  readonly baseUrl: string;
  readonly requests: readonly RecordedRequest[];
  /** Settles once the first half of a body that does not complete has left the server. */
  readonly partBodySent: Promise<void>;
  close(): Promise<void>;
}

export async function startFakeGateway(response: CannedResponse): Promise<FakeGateway> {
  const requests: RecordedRequest[] = [];
  let markPartBodySent = () => {};
  const partBodySent = new Promise<void>((resolve) => {
    markPartBodySent = resolve;
  });
  const server = createServer((request, reply) => {
    requests.push({ method: request.method, path: request.url, headers: request.headers });
    reply.writeHead(response.status, {
      'Content-Type': response.contentType,
      'Content-Length': Buffer.byteLength(response.body),
    });
    answer(reply, response, markPartBodySent);
  });
  await listen(server);
  const { port } = server.address() as AddressInfo;
  return { baseUrl: `http://127.0.0.1:${port}`, requests, partBodySent, close: () => close(server) };
}

export function json(status: number, body: unknown): CannedResponse {
  return { status, contentType: 'application/json', body: JSON.stringify(body), ending: 'complete' };
}

export function text(status: number, body: string): CannedResponse {
  return { status, contentType: 'text/html', body, ending: 'complete' };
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
