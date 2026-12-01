import { defineHandler } from 'void';
import { addMemberByEmail } from '../../../src/lib/boards';
import { datastarResponse, patchElements } from '../../../src/lib/datastar';
import { escapeHtml } from '../../../src/lib/auth-errors';
import { requireBoard } from '../../../src/lib/guard';
import { MemberSchema } from '../../../src/lib/schemas';
import { formFields, validate } from '../../../src/lib/validate';

const message = (text: string) => patchElements(`<p id="error-member" class="error">${escapeHtml(text)}</p>`);

export const POST = defineHandler(async (c) => {
  const { board } = await requireBoard(c);
  const input = validate(MemberSchema, formFields(await c.req.parseBody(), ['email']));
  if (!input.ok) return datastarResponse(message(input.errors.email));
  const user = await addMemberByEmail(board.id, input.value.email);
  return datastarResponse(message(user ? `${user.name} can now see this board.` : 'No account with that email.'));
});
