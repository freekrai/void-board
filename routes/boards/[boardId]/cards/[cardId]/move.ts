import { defineHandler } from 'void';
import { columnPatches } from '../../../../../src/lib/board-patches';
import { moveCard } from '../../../../../src/lib/boards';
import { datastarResponse } from '../../../../../src/lib/datastar';
import { notifyBoard } from '../../../../../src/lib/live/notify';
import { requireBoard } from '../../../../../src/lib/guard';
import { MoveQuerySchema } from '../../../../../src/lib/schemas';

// Buttons build these URLs, so a bad query is a bug or tampering: Void's
// withValidator answers with a JSON 400, which is fine here.
export const POST = defineHandler.withValidator({ query: MoveQuerySchema })(async (c, { query }) => {
  const { board } = await requireBoard(c);
  const moved = await moveCard(board.id, c.req.param('cardId') ?? '', query);
  if (!moved) return c.notFound();
  await notifyBoard(board.id, moved.columns);
  return datastarResponse(...(await columnPatches(board.id, moved.columns)));
});
