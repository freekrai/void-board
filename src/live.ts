// Spike A: void/live. One topic per board, "board:<id>".
import { defineLiveStream } from 'void/live';
import { getBoardForUser } from './lib/boards';

export const live = defineLiveStream({
  id: 'boards',
  // Without onSubscribe any signed-in user could read any board's topic.
  async onSubscribe(ctx) {
    const match = /^board:(.+)$/.exec(ctx.topic);
    const user = ctx.user as { id?: string } | null;
    if (match && user?.id && (await getBoardForUser(match[1], user.id))) return;
    return new Response('Forbidden', { status: 403 });
  },
});
