import { Hono } from 'hono';

type Handler = (c: never) => unknown;

/**
 * Mount route handlers on a bare Hono app. A middleware stands in for Void's
 * auth middleware: it sets `user` (read by requireAuth) and, optionally,
 * `__voidAuth` (the Better Auth instance getAuth returns).
 */
export function testApp(
  routes: Array<[method: string, path: string, handler: Handler]>,
  context: { user?: unknown; auth?: unknown } = {},
) {
  const app = new Hono();
  app.use(async (c, next) => {
    c.set('user' as never, (context.user ?? null) as never);
    if (context.auth) c.set('__voidAuth' as never, context.auth as never);
    await next();
  });
  for (const [method, path, handler] of routes) {
    app.on(method, path, async (c) => {
      const result = await handler(c as never);
      return result instanceof Response ? result : c.json(result);
    });
  }
  return app;
}

export const datastarHeaders = { 'datastar-request': 'true' };

export function form(fields: Record<string, string | Blob>) {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  return body;
}
