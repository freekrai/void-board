import { HTTPException } from 'hono/http-exception';
import { defineHandler } from 'void';
import { getCard } from '../../../../../src/lib/boards';
import { datastarResponse, patchElements } from '../../../../../src/lib/datastar';
import { requireBoard } from '../../../../../src/lib/guard';
import { render } from '../../../../../src/lib/render';
import { CardEditForm } from '../../../../../src/views/board';

export const GET = defineHandler(async (c) => {
  const { board } = await requireBoard(c);
  const card = await getCard(board.id, c.req.param('cardId') ?? '');
  if (!card) throw new HTTPException(404, { message: 'Card not found' });
  return datastarResponse(patchElements(await render(<CardEditForm card={card} />)));
});
