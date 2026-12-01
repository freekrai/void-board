import { BoardFeed } from '../../../durable-objects/board-feed';
import type { BoardNotice } from './notices';
import { readSse } from './sse-reader';

export async function publishViaFeed(boardId: string, notice: BoardNotice) {
  await BoardFeed.get(boardId).publish(notice);
}

export type FeedMessage =
  | { kind: 'snapshot'; seq: number }
  | { kind: 'notice'; seq: number; notice: BoardNotice };

/** Open the board's feed. Pass the browser's Last-Event-ID to replay what it missed. */
export async function subscribeViaFeed(boardId: string, lastEventId: string | null, signal: AbortSignal) {
  const headers = lastEventId ? { 'last-event-id': lastEventId } : undefined;
  const upstream = await BoardFeed.get(boardId).fetch('https://board-feed/connect', { headers });
  if (!upstream.ok || !upstream.body) throw new Error(`feed connect failed: ${upstream.status}`);

  return (async function* (): AsyncGenerator<FeedMessage> {
    for await (const frame of readSse(upstream.body!, signal)) {
      const seq = Number(frame.id);
      if (frame.event === 'snapshot') yield { kind: 'snapshot', seq };
      if (frame.event === 'board') yield { kind: 'notice', seq, notice: JSON.parse(frame.data) };
    }
  })();
}
