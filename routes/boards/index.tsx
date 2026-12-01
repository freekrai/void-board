import { defineHandler } from 'void';
import { requireAuth } from 'void/auth';
import { createBoard, listBoardsForUser } from '../../src/lib/boards';
import { datastarResponse, patchElements, redirect } from '../../src/lib/datastar';
import { BoardSchema } from '../../src/lib/schemas';
import { formFields, validate } from '../../src/lib/validate';
import { Layout } from '../../src/views/layout';

export const GET = defineHandler(async (c) => {
  // Synchronous: Void resolved the session before this handler ran.
  const user = requireAuth(c, { throwRedirect: '/sign-in' });
  const boards = await listBoardsForUser(user.id);
  return c.html(
    <Layout title="Boards" user={user}>
      <h1>Your boards</h1>
      <ul class="list">
        {boards.map((b) => (
          <li>
            <a href={`/boards/${b.id}`}>{b.name}</a> <span class="muted">{b.role}</span>
          </li>
        ))}
      </ul>
      <form class="stack" data-on:submit="@post('/boards', {contentType: 'form'})">
        <label for="name">New board</label>
        <input id="name" name="name" maxlength={80} />
        <p id="error-name" class="error"></p>
        <button class="primary" type="submit">
          Create board
        </button>
      </form>
    </Layout>,
  );
});

export const POST = defineHandler(async (c) => {
  const user = requireAuth(c);
  const input = validate(BoardSchema, formFields(await c.req.parseBody(), ['name']));
  if (!input.ok) {
    return datastarResponse(patchElements(`<p id="error-name" class="error">${input.errors.name}</p>`));
  }
  const board = await createBoard(user.id, input.value.name);
  return datastarResponse(redirect(`/boards/${board.id}`));
});
