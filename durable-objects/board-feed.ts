// One Durable Object per board. It numbers every notice, keeps the
// last 100 in its persisted state (for Last-Event-ID replay) and pushes them
// to the SSE streams it holds open in memory.
import { defineDurableState } from 'void/durable';
import { eventStream, type SseStream } from 'void/sse';
import type { BoardNotice } from '../src/lib/live/notices';

type Entry = BoardNotice & { seq: number };

const LOG_SIZE = 100;

// Streams can't be persisted; keep them per object instance, in memory.
const listeners = new Map<string, Set<SseStream>>();

const frame = (entry: Entry) => ({ event: 'board', id: String(entry.seq), data: JSON.stringify(entry) });

function parseLastEventId(request: Request): number | null {
  const header = request.headers.get('last-event-id');
  // Careful: Number(null) is 0, which would look like "replay from the start".
  if (header === null || !/^\d+$/.test(header)) return null;
  return Number(header);
}

export const BoardFeed = defineDurableState({
  // Pinned so moving or renaming this file keeps the deployed object's storage.
  name: 'board-feed',
  initialState: { seq: 0, log: [] as Entry[] },
  methods: {
    publish(context, notice: BoardNotice) {
      const entry: Entry = { ...notice, seq: context.state.seq + 1 };
      context.state.seq = entry.seq;
      context.state.log = [...context.state.log.slice(1 - LOG_SIZE), entry];
      const open = listeners.get(context.id.toString()) ?? new Set();
      for (const stream of open) stream.send(frame(entry)).catch(() => open.delete(stream));
      return { seq: entry.seq, listeners: open.size };
    },
    stats(context) {
      return { seq: context.state.seq, listeners: listeners.get(context.id.toString())?.size ?? 0 };
    },
  },
  fetch(context, request) {
    const key = context.id.toString();
    const { seq, log } = context.state;
    const lastId = parseLastEventId(request);
    const oldest = log[0]?.seq ?? seq + 1;
    // Replay only if every missed entry is still in the log.
    const canReplay = lastId !== null && lastId <= seq && lastId >= oldest - 1;

    return eventStream(
      async (stream) => {
        const open = listeners.get(key) ?? new Set<SseStream>();
        listeners.set(key, open);
        open.add(stream);
        try {
          if (canReplay) {
            for (const entry of log) if (entry.seq > lastId) await stream.send(frame(entry));
          } else {
            await stream.send({ event: 'snapshot', id: String(seq), data: String(seq) });
          }
          await stream.closed;
        } finally {
          open.delete(stream);
          if (open.size === 0) listeners.delete(key);
        }
      },
      { signal: request.signal },
    );
  },
});

export default BoardFeed;
