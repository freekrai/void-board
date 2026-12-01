import type { Column } from '@schema';
import type { BoardNotice } from './notices';
import { publishViaLive } from './spike-a';
import { publishViaFeed } from './spike-b';

/** Called by every card mutation after its database write. Spike: publish to both. */
export async function notifyBoard(boardId: string, columns: Column[]) {
  const notice: BoardNotice = { columns: [...new Set(columns)], at: Date.now() };
  await Promise.all([publishViaLive(boardId, notice), publishViaFeed(boardId, notice)]);
}
