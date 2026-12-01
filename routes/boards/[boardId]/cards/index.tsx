import { defineHandler } from 'void';
import { columnPatches } from '../../../../src/lib/board-patches';
import { createCard, isColumn } from '../../../../src/lib/boards';
import { datastarResponse, patchElements } from '../../../../src/lib/datastar';
import { notifyBoard } from '../../../../src/lib/live/notify';
import { requireBoard } from '../../../../src/lib/guard';
import { render } from '../../../../src/lib/render';
import { NewCardSchema } from '../../../../src/lib/schemas';
import { formFields, validate } from '../../../../src/lib/validate';
import { NewCardForm } from '../../../../src/views/board';

export const POST = defineHandler(async (c) => {
  const { user, board } = await requireBoard(c);
  const fields = formFields(await c.req.parseBody(), ['column', 'title']);
  const input = validate(NewCardSchema, fields);
  const column = isColumn(fields.column) ? fields.column : 'todo';
  if (!input.ok) {
    const error = input.errors.title ?? input.errors.column;
    const form = await render(<NewCardForm boardId={board.id} column={column} error={error} />);
    return datastarResponse(patchElements(form));
  }

  await createCard(board.id, user.id, input.value.column, input.value.title);
  await notifyBoard(board.id, [input.value.column]);
  // A fresh form, swapped in with mode "replace" so the typed text is cleared.
  const form = await render(<NewCardForm boardId={board.id} column={column} />);
  return datastarResponse(
    ...(await columnPatches(board.id, [input.value.column])),
    patchElements(form, { mode: 'replace' }),
  );
});
