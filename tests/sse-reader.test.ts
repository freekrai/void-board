import { describe, expect, it } from 'vitest';
import { readSse } from '../src/lib/live/sse-reader';

function streamOf(chunks: string[]) {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

describe('readSse', () => {
  it('parses frames split across chunks and skips comments', async () => {
    const body = streamOf([': connected\n\nevent: mess', 'age\nid: 7\ndata: {"a":', '1}\n\n', 'data: x\ndata: y\n\n']);
    const frames = [];
    for await (const frame of readSse(body)) frames.push(frame);
    expect(frames).toEqual([
      { event: 'message', id: '7', data: '{"a":1}' },
      { event: 'message', id: undefined, data: 'x\ny' },
    ]);
  });

  it('cancels the upstream when the consumer stops early', async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new TextEncoder().encode('data: tick\n\n'));
      },
      cancel() {
        cancelled = true;
      },
    });
    for await (const _ of readSse(body)) break;
    expect(cancelled).toBe(true);
  });
});

describe('readSse with a signal', () => {
  it('ends a pending read when the signal aborts', async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({ cancel: () => void (cancelled = true) });
    const controller = new AbortController();
    const frames = readSse(body, controller.signal);
    const next = frames.next();
    controller.abort();
    expect(await next).toEqual({ done: true, value: undefined });
    expect(cancelled).toBe(true);
  });
});
