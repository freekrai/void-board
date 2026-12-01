import { COLUMNS } from '@schema';
import { defineHandler } from 'void';
import { logger } from 'void/log';
import { eventStream, getLastEventId } from 'void/sse';
import { columnPatches } from '../../../src/lib/board-patches';
import { requireBoard } from '../../../src/lib/guard';
import { subscribeViaLive } from '../../../src/lib/live/spike-a';
import { subscribeViaFeed } from '../../../src/lib/live/spike-b';

// Close streams after a while; Datastar ({retry: 'always'}) reconnects and the
// reconnect gets a snapshot or a replay. Keeps any single request short.
const MAX_STREAM_MS = 5 * 60_000;

export const GET = defineHandler(async (c) => {
  const { user, board } = await requireBoard(c);
  const via = c.req.query('via') === 'a' ? 'a' : 'b';
  const lastEventId = getLastEventId(c.req.raw);
  const log = logger.child({ live: via, board: board.id, user: user.id });

  return eventStream(
    async (stream) => {
      const stop = new AbortController();
      void stream.closed.then(() => stop.abort());
      const lifetime = setTimeout(() => void stream.close(), MAX_STREAM_MS);
      const opened = Date.now();
      log.info('live.open', { lastEventId });
      try {
        if (via === 'a') {
          // Subscribe first, then snapshot, so nothing slips in between.
          const notices = await subscribeViaLive(c, board.id, stop.signal);
          for (const event of await columnPatches(board.id, COLUMNS)) await stream.send(event);
          for await (const notice of notices) {
            for (const event of await columnPatches(board.id, notice.columns)) await stream.send(event);
          }
        } else {
          for await (const message of await subscribeViaFeed(board.id, lastEventId, stop.signal)) {
            const columns = message.kind === 'snapshot' ? COLUMNS : message.notice.columns;
            const events = await columnPatches(board.id, columns);
            // Put the id on the last patch, so Last-Event-ID only moves on
            // once the whole update has arrived.
            events[events.length - 1] = { ...events[events.length - 1], id: String(message.seq) };
            for (const event of events) await stream.send(event);
          }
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
