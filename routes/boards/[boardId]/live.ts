import { COLUMNS } from '@schema';
import { defineHandler } from 'void';
import { logger } from 'void/log';
import { eventStream, getLastEventId } from 'void/sse';
import { columnPatches } from '../../../src/lib/board-patches';
import { requireBoard } from '../../../src/lib/guard';
import { subscribeToFeed } from '../../../src/lib/live/feed';

// Close streams after a while; Datastar ({retry: 'always'}) reconnects and the
// reconnect gets a replay or a snapshot. Keeps any single request short.
const MAX_STREAM_MS = 5 * 60_000;

export const GET = defineHandler(async (c) => {
  const { user, board } = await requireBoard(c);
  const lastEventId = getLastEventId(c.req.raw);
  const log = logger.child({ board: board.id, user: user.id });

  return eventStream(
    async (stream) => {
      const stop = new AbortController();
      void stream.closed.then(() => stop.abort());
      const lifetime = setTimeout(() => void stream.close(), MAX_STREAM_MS);
      const opened = Date.now();
      log.info('live.open', { lastEventId });
      try {
        for await (const message of await subscribeToFeed(board.id, lastEventId, stop.signal)) {
          const columns = message.kind === 'snapshot' ? COLUMNS : message.notice.columns;
          const events = await columnPatches(board.id, columns);
          // Put the id on the last patch, so Last-Event-ID only moves on once
          // the whole update has arrived.
          events[events.length - 1] = { ...events[events.length - 1], id: String(message.seq) };
          for (const event of events) await stream.send(event);
        }
      } catch (error) {
        if (!stop.signal.aborted) log.error('live.error', { error: String(error) });
      } finally {
        clearTimeout(lifetime);
        stop.abort();
        log.info('live.close', { ms: Date.now() - opened });
      }
    },
    { signal: c.req.raw.signal },
  );
});
