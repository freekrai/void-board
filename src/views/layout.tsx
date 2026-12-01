import type { Child } from 'hono/jsx';
import { raw } from 'hono/html';

export const DATASTAR_SRC = '/vendor/datastar-1.0.5.js';

type LayoutProps = {
  title: string;
  user?: { name: string; email: string } | null;
  children?: Child;
};

export function Layout({ title, user, children }: LayoutProps) {
  return (
    <>
      {raw('<!doctype html>')}
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>{`${title} · Void Board`}</title>
          <link rel="stylesheet" href="/app.css" />
          <script type="module" src={DATASTAR_SRC}></script>
        </head>
        <body>
          <header class="site-header">
            <a class="brand" href="/">
              Void Board
            </a>
            <nav id="nav">
              {user ? (
                <>
                  <a href="/boards">Boards</a>
                  <span class="muted">{user.name}</span>
                  <button class="link" data-on:click="@post('/auth/sign-out')">
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <a href="/sign-in">Sign in</a>
                  <a href="/sign-up">Sign up</a>
                </>
              )}
            </nav>
          </header>
          <main>{children}</main>
        </body>
      </html>
    </>
  );
}
