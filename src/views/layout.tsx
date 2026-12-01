import type { Child } from 'hono/jsx';
import { raw } from 'hono/html';

export const DATASTAR_SRC = '/vendor/datastar-1.0.5.js';

type LayoutProps = {
  title: string;
  children?: Child;
};

export function Layout({ title, children }: LayoutProps) {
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
            <nav id="nav"></nav>
          </header>
          <main>{children}</main>
        </body>
      </html>
    </>
  );
}
