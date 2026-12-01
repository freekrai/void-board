import { defineMiddleware } from 'void';
import { getUser } from 'void/auth';
import { datastarResponse, isDatastarRequest, redirect } from '../src/lib/datastar';

const PROTECTED = ['/boards', '/live', '/attachments'];

// Signed-out visitors get a normal redirect, or a Datastar redirect script
// when the request came from @get/@post (a 302 would be followed by fetch
// and the sign-in page HTML would be patched into the board).
export default defineMiddleware(async (c, next) => {
  const path = c.req.path;
  const isProtected = PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));
  if (!isProtected || getUser()) return next();

  // Must stay 200: Datastar ignores the body of any other status.
  if (isDatastarRequest(c.req.raw)) return datastarResponse(redirect('/sign-in'));
  return c.redirect('/sign-in');
});
