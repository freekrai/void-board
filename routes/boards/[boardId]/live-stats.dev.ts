// Development-only: how many streams the board's feed object holds open.
import { defineHandler } from 'void';
import { BoardFeed } from '../../../durable-objects/board-feed';
import { requireBoard } from '../../../src/lib/guard';

export const GET = defineHandler(async (c) => {
  const { board } = await requireBoard(c);
  return BoardFeed.get(board.id).stats();
});
