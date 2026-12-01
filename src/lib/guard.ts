import { HTTPException } from 'hono/http-exception';
import type { CloudContext } from 'void';
import { requireAuth } from 'void/auth';
import { getBoardForUser } from './boards';

/** Signed-in user + a board they belong to, or 404 (don't reveal other boards). */
export async function requireBoard(c: CloudContext) {
  const user = requireAuth(c, { throwRedirect: '/sign-in' });
  const board = await getBoardForUser(c.req.param('boardId') ?? '', user.id);
  if (!board) throw new HTTPException(404, { message: 'Board not found' });
  return { user, board };
}
