# Build notes: Void Board (Mastering Void, Part 2)

Raw material for chapters 13 to 21. Every command here was run on macOS (Darwin 27.2, arm64) on 2026-12-01 unless a section says otherwise. Nothing touched a Cloudflare account: no `void deploy`, no `void cloudflare login`, no `void connect`.

## Versions

| Thing | Version |
| --- | --- |
| void | 1.12.2 (pinned exactly) |
| vite | 8.4.0 |
| vitest | 5.1.2 |
| typescript | 7.0.2 |
| hono | 4.13.19 (pinned to match void's own `>=4.13.19 <4.13.20` range, so npm dedupes it) |
| Datastar (browser) | 1.0.5, vendored to `public/vendor/datastar-1.0.5.js` (sha256 `7380e034...d911fd`) |
| Node | 24.22.3 via nvm |
| npm | 11.20.0 |
| workerd / miniflare | 1.20261123.1 / 5.20261123.1-beta (pulled in by void) |

---

## ch13: skeleton

### What I built

- `package.json`, `vite.config.ts` (voidPlugin + Hono JSX through oxc), `void.config.ts` (typed routes, compatibility date), `tsconfig.json` (extends `.void/tsconfig.json`, `jsxImportSource: hono/jsx`).
- `src/views/layout.tsx`: one `Layout` component that renders the whole HTML document, including the doctype through `raw()` from `hono/html`.
- `routes/index.tsx`: the home page, `c.html(<Layout>...</Layout>)`.
- `public/app.css`, `public/vendor/datastar-1.0.5.js`.
- README, MIT LICENSE, `.nvmrc`, `.gitignore`.

### Commands

```sh
mkdir void-board && cd void-board && git init
npm i -D --save-exact void@1.12.2
npm install-scripts approve esbuild better-sqlite3 workerd   # see gotcha 2
npm i -D --save-exact vite@8.4.0 vitest@5.1.2 typescript@7.0.2
npm i --save-exact hono@4.13.19
curl -sSfL -o public/vendor/datastar-1.0.5.js \
  https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar.js
npm install          # postinstall runs `void prepare`
npx vite --port 5183 --strictPort
curl -i http://localhost:5183/
npm run build
npm run typecheck
```

For reference I also scaffolded a throwaway app in a scratch dir to see what `void init` generates:

```sh
CI=1 npx void init --toolchain vite --framework react --starter sqlite --deploy none --no-git
```

### What worked

- An API-only Void app needs no `pages/` and no UI framework. `routes/index.tsx` returning `c.html(<jsx/>)` serves the home page. Response: `content-type: text/html; charset=UTF-8`.
- The oxc config from the server-routing docs (`oxc: { jsx: { runtime: 'automatic', importSource: 'hono/jsx' } }`) works with plain `vite` 8's `defineConfig`. You don't need Vite+.
- `npm run build` writes the Worker to `.cloudflare/output/v1/workers/default/bundle/` (132 KB, 37 KB gzip for this skeleton) and static assets to `.cloudflare/output/v1/workers/default/assets/`.
- `tsc --noEmit` with TypeScript 7.0.2 passes against the generated `.void/` types.

### Gotchas

1. **nvm vs mise.** `source ~/.nvm/nvm.sh && nvm use 24.22.3` printed "Now using node v24.22.3", but `node --version` still said `v26.13.1`. A mise shim directory sat earlier on `PATH`. Fix: `export PATH="$HOME/.nvm/versions/node/v24.22.3/bin:$PATH"`. (26.13.1 also satisfies `^24.22 || >=26.12`, so this would have worked anyway. The point is that `nvm use` can lie to you about which Node is running. Check `node --version`, not the nvm message.)
2. **npm 11.20 blocks dependency install scripts by default.** `npm i -D void` ended with:
   ```
   npm warn install-scripts   workerd@1.20261123.1 (postinstall: node install.js)
   npm warn install-scripts   esbuild@0.25.12 (postinstall: node install.js)
   ...
   npm warn install-scripts Run `npm install-scripts ls` to review, or `npm install-scripts approve <pkg>` to allow.
   ```
   `npm install-scripts approve` writes version-pinned keys (`"esbuild@0.28.2": true`). I replaced them with bare names in `allowScripts` so upgrades don't silently re-block them: `esbuild: true`, `workerd: true`, `better-sqlite3: false`, `fsevents: false`. `better-sqlite3` ships prebuilds for darwin/linux/win32, which load fine without its `node-gyp rebuild` script. Void's own quickstart gives the same advice for pnpm (`better-sqlite3: false`). The Void docs mention only pnpm's `approve-builds`, not npm's new `allowScripts`.
3. **`void init` won't scaffold an API-only app non-interactively.** `CI=1 npx void init --toolchain vite --starter sqlite --deploy none` fails with `init: Pass --framework (react, vue, svelte, solid) when running without an interactive terminal.` There's no `--framework none`. I wrote the files by hand. It's only five files.
4. **`void init` picks an older hono range.** The React starter adds `"hono": "^4.11.9"` while void 1.12.2 depends on `hono >=4.13.19 <4.13.20`. npm happened to dedupe to 4.13.19, but a caret range can drift ahead of void's pinned copy and give you two Hono instances (two `HTTPException` classes, so `instanceof` checks break). Pin hono to void's version.
5. **Hono JSX has no doctype.** `c.html(<html>...)` emits no `<!doctype html>`, so the browser renders in quirks mode. Emit it with `raw('<!doctype html>')` from `hono/html` inside the layout fragment.
6. **Port 5173 can be taken.** Another Void app was already on 5173 on this machine, and `vite --strictPort` failed with `Error: Port 5173 is already in use`. I ran this app on **5183** for all the local tests below. Without `--strictPort` Vite quietly moves to the next free port, which confuses curl scripts.
7. Dev server banner: the Cloudflare Vite plugin noticed it was running under an AI agent and printed a "Local Explorer API" (`/cdn-cgi/local/explorer/api/...`) with D1/KV/R2/DO/scheduled endpoints. Handy, but undocumented in Void's docs.

### Not verified locally

- Nothing deploy-related. `.void/project.json` isn't created until you pick a deploy target.

---

## ch14: Datastar on Void

### What I built

- `src/lib/datastar.ts`: `patchElements(html, opts)`, `removeElements(selector)`, `patchSignals(signals, opts)`, `formatEvents()`, `datastarResponse(...events)`, `readSignals(request)`, `isDatastarRequest(request)`.
- `tests/datastar.test.ts`: 13 Vitest tests, including a small parser that mimics Datastar 1.0.5's client-side parsing.
- Demo routes:
  - `GET /demo`: a page with `data-signals`, `data-bind`, `data-text`, `data-on:click`.
  - `POST /demo/greet`: reads signals from the JSON body and returns one SSE body with a multi-line `datastar-patch-elements` and a `datastar-patch-signals` (`datastarResponse`).
  - `GET /demo/stream`: a long-lived `eventStream()` that appends five multi-line `<li>` items with `mode append` and bumps a signal each time.
  - `GET /demo/naive` (`naive.dev.ts`, dev only): the broken version, for the guide.

### Decision: own helper, not the Datastar TypeScript SDK

I read `@starfederation/datastar-sdk@1.0.0` and chose a 60-line helper instead:

- The helper returns plain `{ event, data, id, retry }` objects that drop into Void's `stream.send()`. That means you keep everything `void/sse` already does: 15-second keep-alive comments, `stream.closed`, abort on `c.req.raw.signal`, and `SseStreamClosedError` on writes after disconnect. The SDK's `ServerSentEventGenerator.stream()` builds its own `ReadableStream`, has no keep-alive pings, and only learns about a disconnect through `cancel()`.
- The same message objects can be written into any stream. That matters in ch18, where the events come from `void/live` or a Durable Object rather than from the handler that opened the stream.
- The SDK's package root (`.`) resolves to the **Node** build (`esm/node/serverSentEventGenerator.js`). On Workers you have to import `@starfederation/datastar-sdk/web`. Easy to get wrong.
- The helper is small enough to unit test exhaustively and to quote in full in the chapter.

The SDK is fine. If you'd rather not own the protocol code, use `@starfederation/datastar-sdk/web`. It also prefixes every line (its `eachNewlineIsADataLine`), so it doesn't have the bug described below.

### Commands

```sh
npx vitest run                         # 13 passed
curl -s -i -X POST http://localhost:5183/demo/greet \
  -H 'content-type: application/json' -H 'datastar-request: true' \
  -d '{"name":"<script>Ada</script>","greetings":2}'
curl -s -N -i http://localhost:5183/demo/stream
curl -s http://localhost:5183/demo/naive
node scratchpad/pw/demo.mjs    # Playwright (playwright-core + cached Chromium) against the dev server
```

### What worked (with evidence)

`POST /demo/greet` with a `<script>` name:

```
content-type: text/event-stream; charset=utf-8

event: datastar-patch-elements
data: elements <div id="greeting">
data: elements   <p>Hello, <strong>&lt;script&gt;Ada&lt;/script&gt;</strong>!</p>
data: elements   <p class="muted">Rendered on the server at 2026-12-01T16:33:32.276Z</p>
data: elements </div>

event: datastar-patch-signals
data: signals {"greetings":3}
```

The `GET /demo/stream` response came back with `transfer-encoding: chunked`, `x-accel-buffering: no`, and five append patches about 300 ms apart.

Headless Chromium, with Datastar 1.0.5 loaded from `/vendor/`: typing `Ada <b>` and clicking "Greet me" produced `<p>Hello, <strong>Ada &lt;b&gt;</strong>!</p>`, the `$greetings` signal went to 1, the stream produced 5 `<li>`s, and `$ticks` reached 5.

### Gotchas

1. **The multi-line `data:` bug (the reason this chapter exists).** `formatSseText()` in `void/sse` splits `data` on `\r\n|\r|\n` and writes `data: <line>` for each line. Datastar 1.0.5 joins the data lines with `\n`, then splits each line at its first space into `key value`. With `stream.send({ event: 'datastar-patch-elements', data: 'elements ' + html })`, only the first line has the `elements` key. Every later line becomes its own bogus key. In the browser, `GET /demo/naive` patched `#greeting` to an **empty** div (`innerHTML === ""`) **with no console error**. The other lines vanish silently. Hono's `html` template and any pretty-printed markup will hit this. JSX output from Hono is single-line, so it hides the bug until somebody uses a template literal. Void's SSE docs don't mention the splitting.
2. **Hono JSX boolean attributes become `="true"`.** `<input data-bind:name />` renders as `data-bind:name="true"`, and Datastar throws `KeyAndValueProvided` (`expression: { rawKey: "bind:name", key: "name", value: "true" }`). Use the value form, `data-bind="name"`. The same applies to any Datastar attribute you'd write without a value in plain HTML.
3. **`readSignals` sources.** Datastar 1.0.5 sends signals as `?datastar=<json>` for GET and DELETE, and as a JSON body (`Content-Type: application/json`) for POST, PUT and PATCH. With `{contentType: 'form'}` it sends the form's `FormData` instead, with no signals (used in ch16 and ch19). Every Datastar request has a `Datastar-Request: true` header.
4. **Datastar 1.0.5 also accepts non-SSE responses**, as I saw in the bundle: `text/html` (patched as elements, with `datastar-selector` and `datastar-mode` headers) and `application/json` (patched as signals). A 204 does nothing. I stuck with SSE everywhere for consistency.
5. **Datastar isn't on npm as 1.x.** The `@starfederation/datastar` npm package stops at `1.0.0-beta.11`. Stable releases (v1.0.0 to v1.0.5) are GitHub releases, served by jsDelivr's `gh/` path. I vendored the bundle so the app has no runtime CDN dependency.
6. `hono/html`'s `html` tag returns a `Promise<HtmlEscapedString>` (or a string). `await` it, then `String()` it before passing it to `patchElements`.

### Not verified

- Behaviour behind a real Cloudflare edge (buffering, compression). Locally the stream flushes per event.

---

## ch15: schema and seed data

### What I built

- `auth.ts` at the root with `defineAuth(({ defaults }) => ({ ...defaults }))`. That turns auth on now, so the Better Auth tables exist and `@auth-schema` is generated before ch16 needs them.
- `db/schema.ts`: `boards`, `board_members` (composite PK), `cards` (`column` enum `todo|doing|done`, `position REAL` for fractional ordering), `comments`, `attachments` (`status pending|ready|failed`, `preview`). Foreign keys point at `userTable.id` from `@auth-schema`. IDs are `crypto.randomUUID()` text. Timestamps are `integer({ mode: 'timestamp_ms' })` with the SQL default `(unixepoch('subsec') * 1000)`.
- `db/migrations/20261201163507_magenta_catseye.sql` (+ `meta/`), generated.
- `db/seed.ts` (`defineSeed`): two users who can sign in (`ada@example.com`, `grace@example.com`, password `correct-horse-battery`), one board with both as members, four cards across the three columns, three comments on the first card.
- npm scripts: `db:generate`, `db:migrate`, `db:seed` (`void db seed --yes`), `db:status`.

### Commands

```sh
npx void prepare            # after adding auth.ts: generates .void/better-auth-schema.ts
npx void db generate        # 9 tables: 5 app + user/session/account/verification
npx void db seed --yes      # "Reset database. Applied 1 migration." / "Seeded from db/seed.ts."
npx void db execute --json "select ...; select ..."
npx void db status          # 20261201163507_magenta_catseye.sql  local: applied
npm run typecheck
```

### What worked

- `void db generate` includes the auth tables in your app's migration (`account`, `session`, `user`, `verification`) as soon as auth is enabled. There's no separate Better Auth CLI step, as the docs promise.
- The seed can import `@auth-schema` and insert into `userTable` / `accountTable` directly, even though `defineSeed`'s `schema` argument only covers `db/schema.ts`.
- Seeded rows: both accounts with `providerId: 'credential'` and 161-character password hashes (32 hex salt + `:` + 128 hex key). `created_at` values like `1796142924816` (ms, 2026-12-01).

### Gotchas

1. **`@auth-schema` doesn't exist until auth is enabled.** Before `auth.ts` existed, `.void/tsconfig.json` had no `@auth-schema` path, so `db/schema.ts` couldn't reference users. Enabling auth (importing `void/auth` anywhere, or adding `auth.ts`) plus `void prepare` generates `.void/better-auth-schema.ts`. On a fresh clone you need `void prepare` (the `postinstall` script) before anything that imports it, which the docs mention in the auth customization section.
2. **Seeding users who can sign in means reproducing Void's password hash.** Void overrides Better Auth's hasher with its own (`node_modules/void/dist/better-auth-shared-*.mjs`, `voidAuthPassword`): `node:crypto` scrypt, `N=16384, r=16, p=1, keylen=64, maxmem=64MiB`, password NFKC-normalized, salt = 16 random bytes as hex **used as a string**, stored as `salt:key`. This is undocumented and internal, so the seed could break on a Void upgrade. The ch16 sign-in test against seeded users is the tripwire. The alternative is to POST to `/api/auth/sign-up/email` after the dev server starts, which needs a running server, so it can't live in `defineSeed`.
3. **`void db execute` with several statements prints nothing** (by design: "SQL with several statements runs as a script without printed results"). Use `--json` to see every statement's rows.
4. `void db seed` resets the local DB, then prints `Restart your dev server if it's running.` The dev server kept serving its old connection until I restarted it.
5. The generated SQL creates `attachments` (which references `user`) before `user`. SQLite accepts forward FK references, and the migration applied cleanly.
6. `defineSeed<typeof import('./schema')>` types `schema` from your schema file only, not the auth tables. Import those from `@auth-schema` yourself.

### Not verified

- Remote D1 (`void db migrate --remote`): needs a Cloudflare login.
