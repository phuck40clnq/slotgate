/** One server-sent event: its name, and the text of its `data` lines. */
export interface ServerSentEvent {
  readonly name: string;
  readonly data: string;
}

// The end of an event. It is looked for in the text joined so far, because a chunk can end anywhere, even inside it.
const blankLine = /\r?\n\r?\n/;

/**
 * Reads the events of a `text/event-stream` body as they arrive, until the body ends. Comment lines only keep the
 * connection alive, and an event that the end of the body cuts off is dropped.
 *
 * @throws {Error} When no byte arrives for `silenceLimitMs`, and the error of the body when it breaks off.
 */
export async function* readEvents(
  body: ReadableStream<Uint8Array>,
  silenceLimitMs: number,
): AsyncGenerator<ServerSentEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  try {
    for (;;) {
      const { done, value } = await withinLimit(reader.read(), silenceLimitMs);
      if (done) {
        return;
      }
      const blocks = (text + decoder.decode(value, { stream: true })).split(blankLine);
      text = blocks.pop() ?? '';
      yield* blocks.map(parseEvent).filter((event) => event !== undefined);
    }
  } finally {
    // Closes the connection when the caller stops early or the server went silent.
    await reader.cancel();
  }
}

async function withinLimit<T>(read: Promise<T>, limitMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const silence = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`No byte arrived for ${limitMs} ms`)), limitMs);
  });
  try {
    return await Promise.race([read, silence]);
  } finally {
    clearTimeout(timer);
  }
}

/** The event in the lines between two blank lines, or `undefined` when they hold no data, such as only a comment. */
function parseEvent(block: string): ServerSentEvent | undefined {
  const fields = block.split(/\r?\n/).map(parseField);
  const data = fields.filter(({ name }) => name === 'data').map(({ value }) => value);
  if (data.length === 0) {
    return undefined;
  }
  return { name: fields.findLast(({ name }) => name === 'event')?.value ?? 'message', data: data.join('\n') };
}

/** Splits a line at its first colon; the empty name before the colon of a comment matches no field. */
function parseField(line: string): { readonly name: string; readonly value: string } {
  const colon = line.indexOf(':');
  return colon === -1
    ? { name: line, value: '' }
    : { name: line.slice(0, colon), value: line.slice(colon + 1).replace(/^ /, '') };
}
