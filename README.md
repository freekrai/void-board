# Void Board

A small team board built with [Void](https://void.cloud) on Cloudflare Workers, rendered with Hono JSX and made interactive with [Datastar](https://data-star.dev). Boards, cards, comments, file attachments, live updates for everyone viewing a board, a nightly digest email and an AI comment summary.

It's the companion app for Part 2 of the *Mastering Void* field guide on rogerstringer.com. Each chapter has a git tag:

| Tag | Chapter |
| --- | --- |
| `ch13` | Skeleton: layout, home page |
| `ch14` | Datastar on Void: the `patchElements` helper and a demo |
| `ch15` | Schema, migrations and seed data |
| `ch16` | Sign-in with Better Auth and Datastar forms |
| `ch17` | Boards and cards CRUD |
| `ch18-spikes` | Both live-update spikes (`void/live` bridge and Durable State) |
| `ch18` | Live boards over a Durable State feed |
| `ch19` | R2 attachments, a queue consumer, the nightly digest cron |
| `ch20` | Streamed AI summary behind a provider interface |
| `ch21` | Tests, build, production checklist |

`NOTES.md` is the build log: commands, measurements and every gotcha.

## Requirements

- Node.js `^24.22.0 || >=26.12.0` (`.nvmrc` pins `24.22.3`)
- npm 11+. The `allowScripts` field in `package.json` approves the native install scripts Void needs (`esbuild`, `workerd`).

No Cloudflare account is needed to run, test or build the app locally.

## Run it

```sh
npm install          # also runs `void prepare` (twice: see NOTES.md, ch21)
npm run db:seed      # local D1: two users, one board
npm run dev          # http://localhost:5173
```

Sign in as `ada@example.com` or `grace@example.com` with password `correct-horse-battery`. Open the same board in two browsers to see live updates.

There is no `void dev` command. The dev server is Vite with `voidPlugin()`, running the Worker in Miniflare (local D1, R2, Queues, Durable Objects).

### Background jobs locally

When the dev server starts it prints a local inbox URL and paste-ready curl commands with a dev trigger token (also in `.void/dev-trigger-token`):

```sh
TOKEN=$(cat .void/dev-trigger-token)
curl -X POST http://localhost:5173/__void/scheduled \
  -H 'Content-Type: application/json' -H "x-void-dev-trigger: $TOKEN" \
  -d '{"cron":"0 7 * * *","scheduledTime":'"$(date +%s000)"'}'
```

The digest email lands in the local inbox at `/__void/inbox` (open the printed URL). Nothing is sent for real.

### AI summaries

`AI_PROVIDER` (in `env.ts`) defaults to `fake`, a deterministic local summarizer. `workers-ai` calls Cloudflare Workers AI, which has no local simulator and needs a Cloudflare account. See ch20 in `NOTES.md`.

On a fresh clone of an older tag (`ch15` to `ch20`), run `npx void prepare` once more before `tsc` (or use `npm run typecheck`, which does). Those tags' `postinstall` runs it only once.

## Other commands

```sh
npm test             # Vitest (handlers, helpers, queue consumer, cron)
npm run typecheck    # void prepare && tsc --noEmit
npm run build        # production build into .cloudflare/output
npm run check        # all three
npm run db:generate  # SQL migration from db/schema.ts changes
npm run db:status    # applied / pending migrations
```

`vite preview` serves the production build locally but needs `BETTER_AUTH_SECRET` in the root `.env` (a shell variable isn't passed through).

## Layout

```
routes/            HTTP routes (file-based; Hono under the hood)
middleware/        global middleware (route protection)
durable-objects/   board feed (live updates), summary quota
queues/            attachment processing
crons/             nightly digest
db/                Drizzle schema, migrations, seed
src/lib/           Datastar helpers, data access, live feed client, AI providers
src/views/         Hono JSX components
tests/             Vitest
public/            static files, including the vendored Datastar 1.0.5 bundle
auth.ts, env.ts    Better Auth config, environment schema
```

## Deploying

Not done from this repo. The procedure is written up in `NOTES.md` (ch21).

## License

MIT, see [LICENSE](./LICENSE).
