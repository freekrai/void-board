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

---

## ch16: sign-in

### What I built

- `GET /sign-in`, `GET /sign-up`: server-rendered forms (`src/views/auth.tsx`). Each form has `data-on:submit="@post('/auth/sign-in', {contentType: 'form'})"` and a `<p id="error-<field>">` under each field, plus `#error-form`.
- `POST /auth/sign-in`, `POST /auth/sign-up`: `c.req.parseBody()`, then valibot (`src/lib/schemas.ts`, `src/lib/validate.ts`), then `getAuth(c).api.signInEmail / signUpEmail`. Failures return one patch per error paragraph. Success returns `redirect('/boards')`.
- `POST /auth/sign-out`: `getAuth(c).api.signOut({ headers })`, then redirect to `/`.
- `redirect(url)` in `src/lib/datastar.ts` (+2 tests): appends `<script data-effect="el.remove()">window.location.href = "..."</script>` to `body`, with `<` escaped as `<`.
- `middleware/01.require-user.ts`: protects `/boards`, `/live`, `/attachments`. A plain navigation gets `302 /sign-in`. A Datastar request gets a 200 SSE redirect script.
- `GET /boards` (placeholder): `requireAuth(c, { throwRedirect: '/sign-in' })`.
- The layout nav shows Boards / name / Sign out when a user is passed in.

### Commands

```sh
npm i --save-exact valibot@1.5.0
npx tsc --noEmit
curl -s -H 'datastar-request: true' -H "Origin: $B" -F email=ADA@example.com \
  -F password=correct-horse-battery -c jar.txt $B/auth/sign-in
curl -s -b jar.txt $B/boards
node scratchpad/pw/auth.mjs    # browser: sign up -> /boards -> sign out -> wrong password
```

### What worked (evidence)

- Unauthenticated `GET /boards`: `302 -> /sign-in`. With `datastar-request: true`: `200` + the redirect-script patch.
- Signing in as the **seeded** user (email given as `ADA@example.com`, lower-cased by valibot) returned `set-cookie: better-auth.session_token=...; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax` and `cache-control: no-store`. So the seed's hand-rolled scrypt hash is compatible with Void 1.12.2.
- Wrong password: `<p id="error-form" class="error">Wrong email or password.</p>`. Duplicate email: `That email already has an account.` (Better Auth code `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`).
- Sign-out cleared `session_token`, `session_data` and `dont_remember` (Max-Age=0). `/boards` then returned 302 again.
- Browser (Chromium + Datastar 1.0.5): sign-up with a short password showed the inline error without navigating; a valid sign-up landed on `/boards` signed in; Sign out returned to `/` with the signed-out nav; a wrong password showed the form error and stayed on `/sign-in`.

### requireAuth: sync or await?

**Synchronous** in 1.12.2. Source (`node_modules/void/dist/auth-*.mjs`):

```js
function requireAuth(c, options) {
  const user = c.get("user");
  if (!user) { /* throw HTTPException 302/303 redirect or 401 */ }
  return user;
}
```

Void's auth middleware runs `auth.api.getSession()` **before** your handler, on every request whose path doesn't start with `/__`, and stores the user with `c.set('user')` and in an `AsyncLocalStorage` (which is what `getUser()` reads). So:

- `const user = requireAuth(c)` is correct. The auth guide and API reference agree.
- The SSE guide's `const user = await requireAuth(c);` works too (awaiting a non-promise is harmless) but suggests a lookup that never happens there. That's a doc inconsistency, not a bug.
- `requireAuth` reads `c.get('user')`, so it needs the context. `getUser()` takes no arguments and reads the AsyncLocalStorage store. Both reflect the session **at the start of the request**: right after `signInEmail` in the same request, `getUser()` is still `null` (the docs say so too). Redirect instead.
- Cost: every page and API request does a session lookup (a D1 read, unless Better Auth's cookie cache is on), even for public pages.

### Gotchas

1. **Datastar ignores the body of any non-200 response.** In the 1.0.5 bundle: `if (status !== 200) { ...; return }` (with special handling for 204 and 3xx). My first middleware returned the redirect script with status 401, and it never ran. Datastar responses that should *do* something must be 200.
2. **A 302 in reply to `@post` gets followed by `fetch`**, and the HTML of the page you redirect to comes back as `text/html`. Datastar 1.0.5 then *patches that HTML into the page*. That's why the middleware checks the `Datastar-Request: true` header and answers with an SSE redirect script instead.
3. **`defineHandler.withValidator()` doesn't suit Datastar forms.** It parses JSON and form bodies (multipart and urlencoded, including `a[b]` nesting), but failures return `400 {"error":"Validation failed","issues":[...]}`, which Datastar won't render (gotcha 1). For forms, call `v.safeParse` yourself and patch the errors. I use `withValidator` for JSON APIs only.
4. **Cookies from `auth.api` calls are forwarded only for trusted origins.** With `Origin: https://evil.example.com` the handler still ran, `signInEmail` succeeded, and my code sent the "success" redirect, but Void dropped the cookie and logged `auth: Did not send cookies set by auth.api calls on a POST request from https://evil.example.com. Add this origin to auth trustedOrigins if it should change the session.` Same-origin and no-`Origin` (curl) requests got the cookie. The default `trustedOrigins` is the request's own origin.
5. **`better-auth` isn't a direct dependency.** Importing `isAPIError` from `better-auth/api` works only because npm hoists void's copy. I duck-type the error instead (`error.body.code`). Better Auth's sign-in failure code is `INVALID_EMAIL_OR_PASSWORD`. I map every API error to one generic message so I don't leak which emails exist. (Sign-up necessarily reveals that an email is taken.)
6. Hono JSX attribute escaping turns `@post('/auth/sign-out')` into `@post(&#39;/auth/sign-out&#39;)` in the HTML source. Browsers unescape attributes, so Datastar sees the right expression.
7. `data-on:submit` on a `<form>` prevents the native submit. Confirmed in the browser: the URL didn't change after a failed sign-in.
8. Better Auth's minimum password length is 8 by default. My valibot schema enforces the same rule, so users see my message rather than Better Auth's.

### Not verified

- Production rate limits on auth endpoints (3 sign-ins per 10 s per IP on Cloudflare per the docs). Dev disables them (`runtime.dev !== true && cloudflareClientIp(request)` in the source).
- `BETTER_AUTH_SECRET` handling in production. Dev uses the fixed `void-dev-better-auth-secret-1234567890` (from source). `vite preview` needs `BETTER_AUTH_SECRET` set in `.env`. See ch21.

---

## ch17: cards CRUD with Datastar

### What I built

- `src/lib/boards.ts`: all queries (boards for a user, membership check, cards by column, create/update/delete, move, comments, add member by email). Card order is a `REAL position`. New cards go to `max(position) + 1000`. Up/down swaps positions with the neighbour in one `db.batch([...])`. Moving to another column appends at the bottom.
- `src/views/board.tsx`: `CardView`, `CardEditForm`, `CardList` (`#cards-<column>`), `ColumnCount` (`#count-<column>`), `NewCardForm` (`#new-card-<column>`), `BoardColumns`, `CardPanel` (comments).
- `src/lib/board-patches.tsx`: `columnPatches(boardId, columns)` re-renders the card list and count of each touched column. Every mutation answers with these patches, and ch18 broadcasts the same ones.
- `src/lib/guard.ts`: `requireBoard(c)` = `requireAuth` + membership, otherwise `HTTPException(404)`.
- `src/lib/render.ts`: `render(jsx) => String(await jsx)`.
- Routes:

| Method | Path | Does |
| --- | --- | --- |
| GET/POST | `/boards` | list, create (redirects to the new board) |
| GET | `/boards/:boardId` | board page: 3 columns, card panel, add-member form |
| POST | `/boards/:boardId/members` | add an existing user by email |
| POST | `/boards/:boardId/cards` | create card (form) → column patches + fresh form (`mode replace`) |
| GET | `/boards/:boardId/cards/:cardId` | open panel with comments; `?view=card` re-renders the card |
| POST | `/boards/:boardId/cards/:cardId` | save edit |
| DELETE | `/boards/:boardId/cards/:cardId` | delete → `removeElements` + column patches |
| GET | `/boards/:boardId/cards/:cardId/edit` | swap the card for its edit form |
| POST | `/boards/:boardId/cards/:cardId/move?to=…` / `?dir=up\|down` | move (uses `defineHandler.withValidator({ query })`) |
| POST | `/boards/:boardId/cards/:cardId/comments` | add comment → re-render panel |

- Valibot schemas in `src/lib/schemas.ts` (board, new card, edit card, move query, comment, member).

### Commands / evidence

```sh
npx tsc --noEmit
npx void db seed --yes && scratchpad/dev-restart.sh
node scratchpad/pw/crud.mjs
```

Browser run (signed in as Ada):

```
after create [..., '<img src=x onerror="window.pwned=1">'] | count 3 | input cleared: "" | pwned: null | img tags in cards: 0
empty title error: A card needs a title.
moved -> todo [...] doing [ 'Fix the sign-up email', 'Write the launch post' ]
reordered todo [ '<img src=x ...>', 'Record a demo video' ]
edited: Line one &amp; &lt;b&gt;two&lt;/b&gt;
comment: First comment from Playwright
deleted; doing [ 'Write the launch post' ] count 1
after reload ... (same state, persisted in D1)
```

curl with a second account (Mallory, not a member): `GET board` 404, `POST card edit` 404, `DELETE card` 404. Ada using a card ID under the wrong board ID: 404.

### Escaping

All user text goes through Hono JSX, which escapes text and attribute values. The XSS title above came back as text and no `<img>` reached the DOM. The few places that build HTML strings by hand (`errorPatches`, the member message) use `escapeHtml()`, or only interpolate my own validation messages. Interpolating IDs into `data-on:click` expressions is safe only because they are server-generated UUIDs. Never put user text into a Datastar expression attribute: escaping protects the HTML, but the expression is still evaluated as JavaScript.

### Gotchas

1. **Vite's first-hit dependency optimisation reloads the page.** The first request that imported `hono/http-exception` logged `[vite] (void_worker) dependency optimized: hono/http-exception` / `optimized dependencies changed. reloading` / `[vite] program reload`, which reloaded my Playwright page mid-test and made the first CRUD run time out. It happens once per new dependency. Rerunning passed. You can pre-list such deps in `optimizeDeps.include`, but I didn't.
2. **Resetting a form after a successful Datastar submit.** Datastar morphs patched elements and keeps live input state, so re-sending the same `<form>` with mode `outer` can leave the typed text in place. Patching the form with `mode: 'replace'` ("replace entire element, reset state") cleared the input. Confirmed in the browser (`input cleared: ""`).
3. **Patch the list, not the column.** In ch18 other viewers receive these patches. If a patch replaced the whole column including its form, it would wipe whatever someone else was typing. So the patches target `#cards-<column>` and `#count-<column>` only. The new-card form is sent back only to the person who submitted it.
4. **`withValidator` + a valibot `union` gives a useless message:** `{"error":"Validation failed","issues":[{"slot":"query","issues":[{"message":"Invalid type: Expected Object but received Object"}]}]}`. Fine for a tampered URL, bad for anything user-facing.
5. `confirm('Delete this card?') && @delete(...)` works as a Datastar expression. `@delete` sends signals as a `?datastar=` query param, like GET.
6. `HTTPException(404)` from a helper turns into a plain-text 404 response. Datastar ignores non-200s (see ch16), so a stale link fails silently in the UI. Acceptable here.
7. `c.req.param('boardId')` is typed `string | undefined` in a helper that takes the generic `CloudContext`. Hence the `?? ''`.

### Optimistic updates: not done

The plan mentioned optimistic signals. I didn't do them. Every action is a round trip that returns patches. Locally the patch arrives in a few ms. On Workers it'll be one round trip plus D1 latency (unmeasured). Datastar's `data-indicator` would be the place to show a pending state.
