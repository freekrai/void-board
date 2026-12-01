import { HTTPException } from 'hono/http-exception';
import { defineHandler } from 'void';
import { addComment, getCard, listComments } from '../../../../../src/lib/boards';
import { datastarResponse, patchElements } from '../../../../../src/lib/datastar';
import { listAttachments } from '../../../../../src/lib/attachments';
import { requireBoard } from '../../../../../src/lib/guard';
import { render } from '../../../../../src/lib/render';
import { CommentSchema } from '../../../../../src/lib/schemas';
import { formFields, validate } from '../../../../../src/lib/validate';
import { CardPanel } from '../../../../../src/views/board';

export const POST = defineHandler(async (c) => {
  const { user, board } = await requireBoard(c);
  const card = await getCard(board.id, c.req.param('cardId') ?? '');
  if (!card) throw new HTTPException(404, { message: 'Card not found' });

  const input = validate(CommentSchema, formFields(await c.req.parseBody(), ['body']));
  if (!input.ok) {
    return datastarResponse(
      patchElements(`<p class="error">${input.errors.body}</p>`, {
        selector: `#new-comment-${card.id} .error`,
      }),
    );
  }
  await addComment(card.id, user.id, input.value.body);
  const [comments, attachments] = await Promise.all([listComments(card.id), listAttachments(card.id)]);
  return datastarResponse(
    patchElements(await render(<CardPanel card={card} comments={comments} attachments={attachments} />)),
  );
});
