import { HTTPException } from 'hono/http-exception';
import { defineHandler } from 'void';
import { columnPatches } from '../../../../../src/lib/board-patches';
import { deleteCard, getCard, listComments, updateCard } from '../../../../../src/lib/boards';
import { datastarResponse, patchElements, removeElements } from '../../../../../src/lib/datastar';
import { notifyBoard } from '../../../../../src/lib/live/notify';
import { listAttachments } from '../../../../../src/lib/attachments';
import { storage } from 'void/storage';
import { requireBoard } from '../../../../../src/lib/guard';
import { render } from '../../../../../src/lib/render';
import { EditCardSchema } from '../../../../../src/lib/schemas';
import { formFields, validate } from '../../../../../src/lib/validate';
import { CardEditForm, CardPanel, CardView } from '../../../../../src/views/board';

async function loadCard(c: Parameters<typeof requireBoard>[0]) {
  const { user, board } = await requireBoard(c);
  const card = await getCard(board.id, c.req.param('cardId') ?? '');
  if (!card) throw new HTTPException(404, { message: 'Card not found' });
  return { user, board, card };
}

// GET: open the card panel with comments, or (?view=card) re-render the card itself.
export const GET = defineHandler(async (c) => {
  const { card } = await loadCard(c);
  if (c.req.query('view') === 'card') {
    return datastarResponse(patchElements(await render(<CardView card={card} />)));
  }
  const [comments, attachments] = await Promise.all([listComments(card.id), listAttachments(card.id)]);
  return datastarResponse(
    patchElements(await render(<CardPanel card={card} comments={comments} attachments={attachments} />)),
  );
});

// POST: save an edit.
export const POST = defineHandler(async (c) => {
  const { board, card } = await loadCard(c);
  const input = validate(EditCardSchema, formFields(await c.req.parseBody(), ['title', 'description']));
  if (!input.ok) {
    const error = input.errors.title ?? input.errors.description;
    return datastarResponse(patchElements(await render(<CardEditForm card={card} error={error} />)));
  }
  await updateCard(board.id, card.id, input.value);
  await notifyBoard(board.id, [card.column]);
  return datastarResponse(...(await columnPatches(board.id, [card.column])));
});

export const DELETE = defineHandler(async (c) => {
  const { board, card } = await loadCard(c);
  // Rows cascade with the card; the files in R2 don't, so remove them first.
  const files = await listAttachments(card.id);
  if (files.length) await storage.delete(files.map((f) => f.storageKey));
  await deleteCard(board.id, card.id);
  await notifyBoard(board.id, [card.column]);
  return datastarResponse(
    removeElements(`#card-${card.id}`),
    ...(await columnPatches(board.id, [card.column])),
  );
});
