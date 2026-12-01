import { defineHandler } from 'void';
import { Layout } from '../src/views/layout';

export const GET = defineHandler((c) =>
  c.html(
    <Layout title="Home">
      <section class="hero">
        <h1>Void Board</h1>
        <p>
          A small team board: boards, cards, comments, attachments and live updates. Built with Void
          on Cloudflare Workers, rendered with Hono JSX, made interactive with Datastar.
        </p>
      </section>
    </Layout>,
  ),
);
