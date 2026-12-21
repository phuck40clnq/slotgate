import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { readEvents, type ServerSentEvent } from './event-stream.ts';

const limitMs = 1000;

/** A body that gives these chunks one by one and then ends, or stays open. */
function bodyOf(chunks: readonly (string | Uint8Array)[], ending: 'ends' | 'stays open' = 'ends') {
  const encoder = new TextEncoder();
  const waiting = chunks.map((chunk) => (typeof chunk === 'string' ? encoder.encode(chunk) : chunk));
  return new ReadableStream<Uint8Array>({
    pull: (controller) => {
      const chunk = waiting.shift();
      if (chunk !== undefined) {
        controller.enqueue(chunk);
      } else if (ending === 'ends') {
        controller.close();
      }
    },
  });
}

/** Lets a test move the clock and the timers of the silence limit until it finishes. */
function useFakeTimers(): void {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  onTestFinished(() => void vi.useRealTimers());
}

async function eventsOf(...chunks: (string | Uint8Array)[]): Promise<ServerSentEvent[]> {
  const events: ServerSentEvent[] = [];
  for await (const event of readEvents(bodyOf(chunks), limitMs)) {
    events.push(event);
  }
  return events;
}

describe('readEvents', () => {
  it('gives the name and the data of each event in turn', async () => {
    expect(await eventsOf('event: seat-counts\ndata: 1\n\nevent: other\ndata: 2\n\n')).toEqual([
      { name: 'seat-counts', data: '1' },
      { name: 'other', data: '2' },
    ]);
  });

  it.each([
    ['inside a line', ['event: seat-co', 'unts\ndata: 1\n\n']],
    ['between the two ends of line', ['event: seat-counts\ndata: 1\n', '\n']],
    ['inside a carriage return and line feed', ['event: seat-counts\r\ndata: 1\r', '\n\r', '\n']],
  ])('joins an event that chunks split %s', async (_place, chunks) => {
    expect(await eventsOf(...chunks)).toEqual([{ name: 'seat-counts', data: '1' }]);
  });

  it('joins a character whose bytes are split between chunks', async () => {
    const bytes = new TextEncoder().encode('data: lớp\n\n');

    expect(await eventsOf(bytes.slice(0, 8), bytes.slice(8))).toEqual([{ name: 'message', data: 'lớp' }]);
  });

  it('gives no event for a comment that keeps the connection alive', async () => {
    expect(await eventsOf(': keep-alive\n\n', 'data: 1\n\n')).toEqual([{ name: 'message', data: '1' }]);
  });

  it('joins several data lines, and drops at most one space after the colon', async () => {
    expect(await eventsOf('data:1\ndata:  2\ndata\n\n')).toEqual([{ name: 'message', data: '1\n 2\n' }]);
  });

  it('drops an event that the end of the body cuts off', async () => {
    expect(await eventsOf('data: 1\n\n', 'data: 2\n')).toEqual([{ name: 'message', data: '1' }]);
  });

  it('gives an event as soon as it is complete, while the body stays open', async () => {
    const events = readEvents(bodyOf(['data: 1\n\n'], 'stays open'), limitMs);

    expect(await events.next()).toEqual({ done: false, value: { name: 'message', data: '1' } });
  });

  it('fails and cancels the body when no byte arrives within the limit', async () => {
    useFakeTimers();
    const cancelled: unknown[] = [];
    const silent = new ReadableStream<Uint8Array>({ cancel: () => void cancelled.push('cancelled') });

    const failure = expect(readEvents(silent, limitMs).next()).rejects.toThrow('No byte arrived for 1000 ms');
    await vi.advanceTimersByTimeAsync(limitMs);

    await failure;
    expect(cancelled).toEqual(['cancelled']);
  });

  it('counts the silence anew after each comment, so that a quiet stream stays open past the limit', async () => {
    useFakeTimers();
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
    const server = writable.getWriter();
    const encoder = new TextEncoder();
    const event = readEvents(readable, limitMs).next();

    await vi.advanceTimersByTimeAsync(limitMs - 1);
    await server.write(encoder.encode(': keep-alive\n\n'));
    await vi.advanceTimersByTimeAsync(limitMs - 1);
    await server.write(encoder.encode('data: 1\n\n'));

    expect(await event).toEqual({ done: false, value: { name: 'message', data: '1' } });
  });

  it('cancels the body when the caller stops reading', async () => {
    const cancelled: unknown[] = [];
    const open = new ReadableStream<Uint8Array>({
      start: (controller) => controller.enqueue(new TextEncoder().encode('data: 1\n\n')),
      cancel: () => void cancelled.push('cancelled'),
    });
    const events = readEvents(open, limitMs);
    await events.next();

    await events.return(undefined);

    expect(cancelled).toEqual(['cancelled']);
  });
});
