import type { Column } from '@schema';
import { publishToFeed } from './feed';

/** Called by every card mutation after its database write. */
export async function notifyBoard(boardId: string, columns: Column[]) {
  await publishToFeed(boardId, { columns: [...new Set(columns)], at: Date.now() });
}
