# Build notes: Void Board (Mastering Void, Part 2)

Raw material for chapters 13 to 21. Every command here was run on macOS (Darwin 27.2, arm64) on 2026-12-01 unless a section says otherwise. The local work below never touched a Cloudflare account. The first real deploy happened afterwards, on 2026-12-01, and is recorded in its own section at the end of this file.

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

---

## ch18: live boards

Goal: everyone viewing a board sees card changes without reloading. I built **two** spikes, measured both, and kept one. Tag `ch18-spikes` (commit `e2d1d41`) has both side by side (the board page picks one with `?live=a|b`). Tag `ch18` has only the winner.

### Shared design (both spikes)

- Mutations (create, edit, move, delete) call `notifyBoard(boardId, columns)` **after** the D1 write. The notice is tiny: `{ columns: ['todo'], at }`.
- The board page opens one long-lived Datastar stream: `<div data-init="@get('/boards/<id>/live', {retry: 'always', retryMaxCount: 1000})">`.
- `GET /boards/:id/live` (`requireBoard` auth) turns each notice into **fresh renders of the touched columns** (`columnPatches`: `#cards-<col>` + `#count-<col>`), re-queried from D1 per viewer. Every new connection starts with a full 3-column snapshot, so a missed event is harmless: the next connect repaints the board.
- Why notices and not pre-rendered HTML: `void/live` caps an event at 64 KiB. A card renders to about 1.2 KB, so a column of ~50 cards would blow it. Rendering per viewer also keeps auth simple. The cost is one D1 query per touched column per viewer per change (see the load numbers).
- `src/lib/live/sse-reader.ts` (tested): parses an upstream SSE body into frames. An `AbortSignal` cancels the reader **while a read is pending**. You need that: a locked body can't be `cancel()`ed from outside, and a `for await` loop can't be `return()`ed mid-read.
- Patches only target `#cards-<col>` / `#count-<col>`, never the new-card form. In the browser, Grace's half-typed draft (`"grace draft"`) survived Ada's live update.
- The server closes each stream after 5 minutes (`MAX_STREAM_MS`). Datastar's `retry: 'always'` reconnects, so no single request lives forever. I did **not** measure Cloudflare's real limits on long-lived responses. That needs a deploy.

### Spike A: bridge `void/live` into a Datastar stream (`src/live.ts`, `src/lib/live/spike-a.ts` at `ch18-spikes`)

- `defineLiveStream({ id: 'boards', onSubscribe })`. `onSubscribe` allows topic `board:<id>` only for members (without it, any signed-in user could subscribe to any board).
- Publish: `live.publish('board:<id>', notice, { type: 'board' })`.
- The bridge: `void/live`'s stream speaks its own envelope (`event: message`, `data: {"subscriptionId","topic","type","eventId","data"}`), meant for the browser helper `connectLiveStream()` from `void/live/client`. Datastar can't read that, and an API-only app has no client bundle. So the Worker route opens the live connection **server-side**: `live.connect()`, then `live.control()` to subscribe, then it reads the upstream SSE body, parses envelopes, renders patches and writes them to its own `eventStream`.
- **Doc gap / workaround:** there's no server-side subscribe API. `connect(c)` reads `?connectionId=` (16 to 256 chars) from `c.req.raw.url`, and `control(c)` reads `{connectionId, operations}` from `c.req.raw`'s JSON body. A GET handler has neither, so I passed a minimal fake context: `{ req: { raw: syntheticRequest }, env: c.env, get: (k) => c.get(k) }`. It works because `live` only touches `ctx.req.raw`, `ctx.env` and `ctx.get('user')` (read from `node_modules/void/dist/live-*.mjs`). It's still relying on internals.
- Subscribe **before** sending the snapshot, so nothing slips through between them.
- `Last-Event-ID`: not usable. `void/live` doesn't set SSE `id:` fields and doesn't store events (at-most-once, by design per the docs). Every reconnect gets a snapshot instead.

### Spike B: Durable State + our own stream (`durable-objects/board-feed.ts`, `src/lib/live/feed.ts`): KEPT

- `defineDurableState` with persisted state `{ seq, log }` (the last 100 notices, numbered). Open `SseStream`s live in a **module-level `Map`** keyed by `context.id.toString()`, because streams can't be persisted.
- `publish(notice)` (RPC method): `seq++`, append to the log, `stream.send()` to every open stream without awaiting, return `{ seq, listeners }`.
- The `fetch` hook: reads `Last-Event-ID`. If every missed entry is still in the log, it replays them. Otherwise it sends `event: snapshot` with the current `seq`. Then it holds the stream open until it closes.
- The Worker route forwards the browser's `Last-Event-ID` to `BoardFeed.get(boardId).fetch(...)`, turns frames into column patches, and puts `id: <seq>` on the **last** patch of each update, so Datastar's `last-event-id` only advances once a whole update has arrived.
- `void prepare` added a `BOARD_FEED` binding (`BoardFeedDurableObject`, migration tag `void-durable-board-feed-v1`) to `void.lock.json`. Commit that file.

### Measurements (local dev, Miniflare, one MacBook, so not production numbers)

Two signed-in clients (Ada, Grace) on one board, 20 card creations by Ada, timed from POST start to the patch arriving on each stream (`scratchpad/pw/live-test.mjs`):

| | A: void/live bridge | B: Durable State feed |
| --- | --- | --- |
| POST create-card p50 / p95 | 15.9 / 40.8 ms | 11.8 / 27.3 ms (final code: 17.8 / 34.1) |
| Patch at both viewers p50 / p95 | 15.5 / 40.5 ms | 11.6 / 27.0 ms (final: 17.3 / 33.7) |
| Browser: Grace sees Ada's card | 64 ms | 56 ms (final: 61 ms) |
| Reconnect after 3 missed changes | full snapshot (6 patches) | **replay** of exactly the 3 missed updates (`#98 #99 #100`) |
| 260 concurrent viewers on one board | **256 OK, 4 rejected `TOPIC_FULL`** | 260 OK |
| One publish to 256/260 viewers | POST 312 ms, all 256 got it | POST 645 ms, all 260 got it |
| 300 sequential open/close cycles | 10.4 s, **31 failed `TOPIC_FULL`** | 3.2 s, 0 failed |
| Freed slot after 256 viewers disconnect | ~10.2 s until a 257th could subscribe | n/a (no cap) |
| Dead stream noticed by the server side | ~10 s (subscription released) | Worker: immediately (`live.close` logged). DO: on its next write, ~10 s here (the 15 s keep-alive) |
| Dev-server restart mid-session ("deploy") | Datastar reconnected, next change shown 2.4 s after restart | same, 2.4 s. DO `seq` survived the restart |
| Signed-out stream | 200 + redirect script | same |
| Non-member stream | 404 | 404 |

Load caveat: the 260-viewer publish times are dominated by 260 Worker streams each re-querying D1 at once, against Miniflare's single local SQLite file. That says nothing about production D1. Delivery itself is a fan-out of small notices.

### Why B won

1. **No 256-viewer ceiling, and no stale-subscription window.** In A, closed connections keep their topic slot for ~10 s. A burst of reconnects (a deploy, a flaky network, people reloading) double-counts viewers and gets `TOPIC_FULL` well below 256 real people. I hit it with 31 of 300 sequential reconnects from a *single* user. The cap can't be raised (`maxSubscriptionsPerTopic` max is 256).
2. **`Last-Event-ID` works end to end.** Datastar 1.0.5 tracks SSE `id:` and sends `last-event-id` on retry. B numbers events and replays from its log, falling back to a snapshot. With A you only ever get snapshots.
3. **Less glue that depends on internals.** A needs the fake-context shim and an envelope parser. B is a plain `fetch` to our own object.
4. A's `publish()` waits for delivery to every connection. B's `publish` returns after updating state; the sends go out in the background.

What B costs, and what A does better:

- B's Durable Object stays in memory for as long as any viewer is connected. Streaming responses don't hibernate the way WebSockets can, so expect duration charges per active board on Workers Paid (not measured).
- B's dead-stream cleanup is lazy: the DO only finds out on its next write (a publish or the 15 s keep-alive). Harmless, but `listeners` counts are briefly wrong.
- One object per board serializes every publish for that board. Fine for a team board, not for a 10k-viewer broadcast.
- Durable State persists the **whole** state value after every operation (`#run` then `#persist`), with a `structuredClone` per call. Keep the log small. Notices are ~60 bytes, so 100 entries is nothing. Don't put rendered HTML in it.
- A is less code if you don't need replay and you're under ~100 viewers per topic, and it multiplexes many topics over one connection. With a client-side bundle (`connectLiveStream`) you'd skip the server-side bridge entirely, but then you're not doing pure Datastar.

### Gotchas

1. **`Number(null) === 0`.** My first spike B used `Number(request.headers.get('last-event-id'))`. With no header that's `0`, which looked like "replay from 0". With an empty log nothing was sent and the stream sat open and silent. I spent a while suspecting Durable State's `fetch` (dev-only probes showed a raw `ReadableStream` and a delayed `eventStream` from the DO both streamed fine) before finding it. Parse the header with `/^\d+$/` and treat anything else as "no id". Edge cases now verified: `last-event-id: 1` (older than the log), `99999` (from the future) and `abc` all get a snapshot stamped with the current seq.
2. **Datastar only reconnects on a clean end with `retry: 'always'`.** The default `'auto'` retries on errors only. Defaults: `retryInterval` 1 s, `retryScaler` 2, `retryMaxWait` 30 s, `retryMaxCount` 10. I set `retryMaxCount: 1000` because the 5-minute server-side close means a long session reconnects many times. (I didn't measure whether the counter resets after a successful connection.)
3. `void/live`'s `TOPIC_FULL` reaches you as a **successful** control response: `{"accepted":true, "results":[{"ok":false, "error":{"code":"TOPIC_FULL"}}]}`. Check `results[i].ok`, not just `accepted`.
4. In both designs, a stream handler keeps using `db` from `void/db` long after the handler returned its `Response`. That worked locally (request scope survives inside the `eventStream` callback). I couldn't verify it against production D1 sessions.
5. `getUser()` inside `onSubscribe` is not needed. The hook gets `ctx.user` (resolved from `c.get('user')`).
6. Durable State's `fetch` hook runs through the same serialized queue as its methods. `eventStream()` returns its `Response` immediately, so a long-lived stream does **not** block later `publish()` calls (confirmed: publishes reached open streams).

### Not verified locally

- How long Cloudflare keeps a streaming response open, and what happens to open streams on a real deploy or rollback. The docs say live state is dropped. Here, restarting the dev server stood in for a deploy.
- Cost of a DO held awake by open streams.
- Real D1 latency in `columnPatches` under fan-out.

---

## ch19: attachments and background jobs

### What I built

- **Upload** `POST /boards/:boardId/cards/:cardId/attachments` (Datastar `@post(..., {contentType: 'form'})` on a `<form enctype="multipart/form-data">` with `<input type="file" name="file">`):
  - rejects bodies whose `Content-Length` is over 5 MB + 64 KB before parsing
  - `checkUpload()`: must be a non-empty `File`, ≤ 5 MB, MIME type in an allow-list (PNG, JPEG, GIF, WebP, PDF, text/plain, text/markdown, text/csv)
  - `storage.put(key, bytes, { httpMetadata: { contentType }, customMetadata: { filename } })`. The key is **ours** (`attachments/<board>/<card>/<uuid>`), never the filename.
  - inserts an `attachments` row (`status: 'pending'`), then `queues.attachments.send({ attachmentId })`
  - answers with a patch of the attachment list
- **List** `GET .../attachments`: re-renders the list. While any item is pending, the list carries `data-on-interval__duration.1s="@get('.../attachments')"`, so it polls until the queue finishes, and the attribute disappears once nothing is pending.
- **Queue** `queues/attachments.ts` (`defineQueue<{ attachmentId }>`, `maxRetries = 3`, `retryDelay = 10`): reads the object from R2, checks magic bytes against the declared type (`sniffMatches`), writes a one-line `preview` (text excerpt, PNG dimensions from IHDR, PDF page count), and sets `ready` or `failed`. On the final attempt it marks the row `failed` itself, because Void configures **no dead-letter queue** and Cloudflare drops exhausted messages.
- **Download** `GET /attachments/:attachmentId`: `requireAuth` + membership via a join (attachment → card → board_members), `object.writeHttpMetadata`, `etag`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, `Content-Disposition: attachment; filename*=UTF-8''…`, `Cache-Control: private, no-store`.
- **Card delete** now removes the card's R2 objects first (`storage.delete(keys)`). Rows cascade in D1, files in R2 don't.
- **Cron** `crons/nightly-digest.ts` (`export const cron = '0 7 * * *'`): loads 24 h of activity per board (`src/lib/digest.ts`), builds one plain-text digest per member (`buildDigest`, pure and tested) and sends it with `sendEmail`. **In dev that goes to Void's local inbox, never a real mailbox.** `void.config.ts` sets `email: { from: 'Void Board <digest@example.com>' }` (change it before a real deploy).
- Tests: `tests/attachments.test.ts`, `tests/digest.test.ts` (26 tests total now).

### Commands

```sh
npx void prepare && npx tsc --noEmit
scratchpad/dev-restart.sh
# dev server prints (once crons/queues exist):
#   [void] Email inbox: http://localhost:5183/__void/inbox?token=<token>
#   [void] Detected 1 cron and 1 queue. Trigger locally:
#     curl -X POST http://localhost:5183/__void/scheduled -H "x-void-dev-trigger: <token>" -d '{"cron":"0 7 * * *","scheduledTime":...}'
#     curl -X POST http://localhost:5183/__void/queue -H "x-void-dev-trigger: <token>" -d '{"queue":"attachments","messages":[...]}'
TOKEN=$(cat .void/dev-trigger-token)
curl -X POST http://localhost:5183/__void/scheduled -H 'Content-Type: application/json' \
  -H "x-void-dev-trigger: $TOKEN" -d '{"cron":"0 7 * * *","scheduledTime":'"$(date +%s000)"'}'
curl -X POST http://localhost:5183/__void/queue -H 'Content-Type: application/json' \
  -H "x-void-dev-trigger: $TOKEN" \
  -d '{"queue":"attachments","messages":[{"id":"1","timestamp":'"$(date +%s000)"',"body":{"attachmentId":"nope"},"attempts":1}]}'
curl -H "x-void-dev-trigger: $TOKEN" http://localhost:5183/__void/inbox
node scratchpad/pw/upload.mjs
npm run build
```

### Evidence

- curl uploads: `notes.txt` (text/plain) went `pending`, then `ready` with preview "Launch checklist - write post - record demo". `red.png` (640×480, generated) became `ready`, "PNG image, 640×480". `fake.png` (a `<script>` declared as `image/png`) became `failed`, "Contents don't match the file type." `big.txt` (6 MB) was rejected with "Files can be at most 5 MB." `page.html` (text/html) was rejected with `Files of type "text/html" aren't allowed.`
- Locally, `queues.attachments.send()` invoked the consumer straight away. All three were processed within ~1 s (`attachment.ready` / `attachment.rejected` in the log).
- Download: `200`, `content-type: text/plain`, `content-disposition: attachment; filename*=UTF-8''notes.txt`, `x-content-type-options: nosniff`, `content-security-policy: default-src 'none'; sandbox`, `cache-control: private, no-store`. The bytes matched the upload. Non-member: `404`. Signed out: `302`.
- Browser (Chromium, Datastar 1.0.5): uploading `red.png` through the form showed `pending`, then the 1 s poll flipped it to `ready · PNG image, 640×480`, and the `data-on-interval` attribute was gone afterwards. Uploading `page.html` showed the type error inline. Datastar's `contentType: 'form'` sends `FormData`, so files go as multipart with no extra code.
- Manual queue dispatch returns the consumer's decision per message: missing row → `{"ok":true,"decisions":{"1":{"action":"ack"}}}`. Row whose R2 object is gone, `attempts: 1` → `{"action":"retry","delaySeconds":10}`. Same with `attempts: 4` → `{"action":"ack"}`, and the row became `failed / Processing failed.`
- Card delete with 4 attachments: R2 object count went from 6 to 2 (local explorer `GET /cdn-cgi/local/explorer/api/r2/buckets/default/objects`).
- Cron: without the token `401 {"error":"unauthorized"}`. With the token `200 {"ok":true}`, log `{"msg":"digest.done","members":2,"sent":2,...}`, and two messages in `/__void/inbox` ("Void Board digest for 2026-12-01", From `Void Board <digest@example.com>`, To ada@/grace@). Raw `.eml` at `/__void/inbox/<id>/raw`.
- Build output (`.cloudflare/output/v1/workers/default/worker.config.json`): bindings `DB` (d1), `STORAGE` (r2), `QUEUE_ATTACHMENTS` (queue), `BOARD_FEED` (durable-object, sqlite), `ASSETS`. Triggers: `scheduled 0 7 * * *` and `queue attachments {maxRetries: 3, retryDelay: 10}`. Compatibility flags `["nodejs_compat"]`. Worker `index.js` is 1,003 KB (246 KB gzip).

### Gotchas

1. **D1 caps bound parameters at 100 per statement.** My first digest used `inArray(comments.cardId, cardIds)`. After the ch18 load tests the board had 100+ cards and the cron failed with `D1_ERROR: too many SQL variables at offset 360: SQLITE_ERROR`, wrapped in `AggregateError: Scheduled jobs failed: crons/nightly-digest.ts` and a 500 from `/__void/scheduled`. Rewritten as join + `groupBy` queries with a fixed parameter count. Watch any `inArray` over user-controlled lists.
2. **Unknown cron expressions succeed silently.** `POST /__void/scheduled` with `"cron":"5 5 * * *"` (no such job) returned `200 {"ok":true}` and ran nothing. A typo in your curl looks like success.
3. **The "paste-ready curl" printed by the dev server has no `Content-Type` header.** It worked anyway, but the docs' version includes `Content-Type: application/json`. The trigger token is in `.void/dev-trigger-token` and is stable across restarts (same file since 09:31).
4. **No email binding in the build.** Even with `email.from` set and `sendEmail` imported, `worker.config.json` had no `SEND_EMAIL` binding. Per the docs, direct Cloudflare deploys need `void email setup --platform cloudflare` (and Workers Paid) first. Until then `sendEmail` returns `BINDING_MISSING` (it returns a result, it doesn't throw), so the cron logs `digest.failed` instead of crashing. Not verified remotely.
5. **Queues have no dead-letter queue in Void.** Handle the last attempt yourself (`message.attempts > maxRetries`), or a row stays `pending` forever. `message.attempts` starts at 1.
6. **`retry({ delaySeconds })` locally:** the manual endpoint reports the decision. I didn't verify that Miniflare re-delivers after the delay when the message came from `queues.attachments.send()`.
7. **R2 objects don't cascade.** `onDelete: 'cascade'` cleans up rows only. Delete the objects in the handler (done) or sweep orphans in a cron (not done; deleting a whole board still orphans its files).
8. Queue consumer options must be literal `export const` numbers in the queue file (`maxRetries`, `retryDelay`). They showed up in the build's trigger config.
9. Test-script gotchas (not Void's): zsh doesn't word-split `$VAR` (`set -- $ROW` gave nothing), and the shell's `grep` here is ugrep, which missed a match on a very long SSE line.

### Not verified

- Real Cloudflare Queues delivery, batching and retry timing. Real R2. Cron firing on schedule (only the manual trigger was exercised). Real email delivery.
- Workers request body size limits (100 MB on Free/Pro per Cloudflare). My 5 MB cap sits well under them.

---

## ch20: an AI touch

### What I built

- `src/lib/ai/summarizer.ts`: a `Summarizer` interface (`stream(input, signal): AsyncIterable<string>`) plus the prompt (`summaryMessages`).
- `src/lib/ai/fake.ts`: a deterministic fake ("N comments from A and B." + the first sentence of each comment), streamed a word at a time (25 ms per word by default). **The default in dev and tests. Needs no Cloudflare account.**
- `src/lib/ai/workers-ai.ts`: the real provider. `ai.run('@cf/meta/llama-3.1-8b-instruct-fast', { messages, max_tokens: 200, stream: true })`, with the returned SSE stream parsed by the ch18 `readSse`. `tokenFromFrame` handles both `{"response": "..."}` and OpenAI-style `{"choices":[{"delta":{"content":"..."}}]}` frames, and stops at `[DONE]`.
- `src/lib/ai/index.ts`: `getSummarizer()` picks by `env.AI_PROVIDER`.
- `env.ts`: `AI_PROVIDER: oneOf(['fake', 'workers-ai']).default('fake')`.
- `durable-objects/summary-quota.ts`: Durable State fixed-window counter per user (10 summaries per hour). Over the limit, the route throws `new UsageLimit({ resource: 'ai', reason: 'rate_limit', message, retryAt })` from `void/limits`, the same error type `void/ai` itself rejects with when an account or platform is over quota, so one `catch` handles both.
- `POST /boards/:boardId/cards/:cardId/summary`: an `eventStream` that patches `#summary` with the growing text after every token, then a final note (`Summarized by fake in 670 ms`). It catches `UsageLimit` and shows "You've used your 10 summaries for this hour. Try again after HH:MM UTC.", and catches other errors with a generic message plus a `summary.error` log line.
- Card panel: a "Summarize comments" button with `data-on:click="@post('.../summary')"`, `data-indicator="summarizing"` and `data-attr:disabled="$summarizing"`.
- `tests/ai.test.ts` (5 tests): the fake is deterministic and honours abort. The Workers AI provider is tested with `vi.mock('void/ai')` feeding a stream shaped like Workers AI's: tokens are joined, `ai.run` gets the expected model and inputs, and `UsageLimit` propagates.

### Commands / evidence

```sh
npx void prepare && npx tsc --noEmit && npx vitest run     # 31 passed
curl -s -N -b jar.txt -H "Origin: $B" -X POST "$B/boards/$BID/cards/$CID/summary"
node scratchpad/pw/summary.mjs
```

- Stream (fake): `<p>…</p> Summarizing 3 comments` → `<p>3</p> Writing…` → … → `<p>3 comments from Grace and Ada. Lead with the live board demo, it sells itself. Agreed. Add a short FAQ about pricing at the end.</p> Summarized by fake in 670 ms`.
- Quota: calls 1 to 10 succeeded and call 11 showed `You've used your 10 summaries for this hour. Try again after 18:01 UTC.` A different user (Grace) has her own quota.
- Browser: the button was disabled while streaming (`data-indicator`), and I saw 19 distinct progressive renders of `#summary` before the final one.
- `void prepare` added `SUMMARY_QUOTA` / `SummaryQuotaDurableObject` (migration `void-durable-summary-quota-v1`) to `void.lock.json`.

### Importing `void/ai` without a Cloudflare login: what actually happens

I read the plugin source (`node_modules/void/dist/index.mjs`, `shouldBindWorkersAi` and `readVoidDevCredentials`) before running anything:

- `vite build` always injects a Workers AI binding (`AI`) when a scanned file imports `void/ai`.
- `vite dev` injects Cloudflare's **remote** AI binding only when the project is **saved with the direct Cloudflare destination** (`.void/project.json` → `platform: cloudflare`, which `void init --deploy cloudflare` or a first `void deploy --platform cloudflare` writes). Otherwise dev uses the Void platform proxy, which needs a Void login token.
- This project has neither, so dev starts normally and prints: `[void] AI requires authentication. Run \`void account login\`, then restart the dev server.` Nothing is called and nothing opens a browser.
- With `AI_PROVIDER=workers-ai` in `.env`, a summary request fails *before any network call* (`resolveBackend()` in `dist/runtime/ai/index.mjs`) with `Error: ai: Not available. Configure a Workers AI binding (env.AI) for direct Cloudflare development or deployment, or connect and link a Void platform.` The route caught it and showed "Summarizing failed. Try again in a moment."
- A bad value (`AI_PROVIDER=nope`) fails at worker boot: `Invalid env "__init__": Env validation failed at worker boot: • AI_PROVIDER: Expected one of fake, workers-ai, got "<redacted>"` (Void redacts the value in the message).

### What you need to run Workers AI for real (not done here)

1. A Cloudflare account with Workers AI (it's on Workers Free, metered in neurons, with a daily free allowance. Check current pricing).
2. Point the project at your account: `npx void deploy --platform cloudflare` once (it signs you in through the browser and saves `platform: cloudflare` in `.void/project.json`), or `npx void connect --platform cloudflare`, or set `CLOUDFLARE_API_TOKEN` (+ `CLOUDFLARE_ACCOUNT_ID`) with Workers AI permissions in CI.
3. For **dev against real Workers AI**: after step 2, `npm run dev` binds `AI` remotely (calls are billed to your account). Put `AI_PROVIDER=workers-ai` in `.env`.
4. For **production**: `npx void secret put AI_PROVIDER` with value `workers-ai` (env.ts keys that aren't `VITE_*` are server values set via `void secret`). Keeping the default `fake` in production is a valid choice for a demo.
5. Optional: an AI Gateway (`ai: { gateway: 'name' }` in `void.config.ts`) for caching and logs. Only needed for `ai.provider()` requests.
6. Verify the model ID: `@cf/meta/llama-3.1-8b-instruct-fast` came from my knowledge of the Workers AI catalog. I couldn't list models without an account (`ai.models()` needs the binding).

### Gotchas

1. **Workers AI has no local simulator**, and the remote binding is gated on the saved deploy target, not on a flag. You can't "just try" `void/ai` locally without connecting an account. Hence the interface-plus-fake design.
2. **`new UsageLimit()` requires `message`.** TypeScript: `Property 'message' is missing in type '{ resource: "ai"; reason: "rate_limit"; retryAt: string; }'`. The ai guide only shows catching it. `resource` is one of `"ai" | "sandbox" | "requests" | "execution"` and `reason` one of `"monthly_quota" | "rate_limit" | "concurrency" | "runtime_budget" | "cpu"` (from `@void/edge` types).
3. **An uncaught `UsageLimit` becomes a structured HTTP 429** in a Void route (per the docs). That's useless to Datastar, which ignores non-200 responses (ch16). Catch it inside the stream and patch a message instead.
4. `ai.run(..., { stream: true })` resolves to a `ReadableStream` of SSE bytes. TypeScript types it as the model's output union, so I cast it to `ReadableStream<Uint8Array>`. The frame shape is from Cloudflare's docs and the tests use a fixture. **Unverified against the live service.**
5. Re-rendering the whole `#summary` per token is simple and morphs cleanly. For long outputs, appending tokens (`mode: 'append'` into a `<span>`) would send less.

### Not verified

- Any real Workers AI call, model availability, streaming frame format, latency, or neuron cost.
- A platform-originated `UsageLimit` (only my own quota threw one).

---

## ch21: test, ship, operate

### Tests (Vitest 5.1.2, plain `vitest`, not Vite+)

`npm test` → **7 files, 44 tests, ~0.5 s**:

| File | What it covers |
| --- | --- |
| `tests/datastar.test.ts` (15) | SSE framing, multi-line prefixing, CRLF, the naive-frame failure, signals, `redirect()` escaping, `readSignals` |
| `tests/sse-reader.test.ts` (3) | upstream SSE parsing, cancel on early exit, abort during a pending read |
| `tests/attachments.test.ts` (6) | upload checks, previews (PNG size, text, PDF pages), magic-byte sniffing |
| `tests/digest.test.ts` (2) | `buildDigest` |
| `tests/ai.test.ts` (5) | fake summarizer; Workers AI provider with `void/ai` mocked; `UsageLimit` passes through |
| `tests/handlers.test.ts` (11) | real route modules on a Hono app: create card (escaping, patches, `notifyBoard`), validation error, non-member 404, signed-out 303, move + `withValidator` 400, upload → R2 + D1 + queue, disallowed type, queue consumer (ready / failed), sign-in (normalised email, Better Auth error) |
| `tests/cron.test.ts` (2) | digest cron with the **real** `sendEmail` captured by `createEmailTestHarness` from `void/email/testing` |

How the handler tests work (all quotable, in `tests/helpers/`):

- **`void/db`** → `vi.mock('void/db', async () => ({ ...(await vi.importActual('drizzle-orm')), db: proxyToTestDb }))`. The test DB is Drizzle on **in-memory better-sqlite3 with the app's real migration SQL applied** (`tests/helpers/test-db.ts`), so queries, constraints and foreign keys run for real. D1's `db.batch()` doesn't exist on better-sqlite3, so the helper adds a sequential stand-in. `drizzle-orm@0.45.4` and `better-sqlite3@13.2.0` are pinned as devDependencies to match what void itself installs.
- **`void/storage`, `void/queues`** → small in-memory fakes via `vi.mock`, as in Void's testing guide.
- **`void/auth` isn't mocked at all.** `requireAuth` only reads `c.get('user')` and `getAuth` reads `c.get('__voidAuth')`, so `tests/helpers/app.ts` mounts route exports on a bare `new Hono()` behind a middleware that sets those two values. `defineHandler(fn)` with one argument is the identity function (`node_modules/void/dist/handler-*.mjs`), so route exports can be passed straight to `app.on(method, path, ...)`. `withValidator` handlers still validate.
- The live-feed notifier is mocked at our own module (`../src/lib/live/notify`), because Durable Objects don't exist in Node.
- Queue consumers and crons are plain default exports: call them with a fake batch (`{ messages: [{ body, attempts, ack, retry }] }`) or a fake controller (`{ cron, scheduledTime }`).

### Build

`npm run build` → `.cloudflare/output/v1/workers/default/`. Worker `index.js` 992 KB (243 KB gzip). Bindings in `worker.config.json`: `DB` (D1), `STORAGE` (R2), `QUEUE_ATTACHMENTS`, `BOARD_FEED` and `SUMMARY_QUOTA` (SQLite Durable Objects), `ASSETS`. Triggers: cron `0 7 * * *` and the `attachments` queue consumer. Flags: `nodejs_compat`. `npm run check` (typecheck + test + build) passes.

### `vite preview` of the production build

- Without `BETTER_AUTH_SECRET`, **every** route returns 500, including the public home page, with `Error: auth: Missing Better Auth secret. Set BETTER_AUTH_SECRET.` (the auth middleware runs on every request).
- `BETTER_AUTH_SECRET=... npx vite preview` (a **shell** variable) did **not** reach the Worker. Still 500.
- `BETTER_AUTH_SECRET=<hex>` in the root **`.env`** worked: home 200, sign-in (seeded user) and sign-up OK, board creation, the live stream (6 snapshot patches) and card creation all worked. Preview uses the **same local D1** as dev.
- `/__void/scheduled` in preview returns 401, as documented ("unavailable in `vite preview`").

### Gotchas

1. **`email.from` from `void.config.ts` isn't applied under Vitest.** The cron test's real `sendEmail` returned `INVALID_FROM: email: 'from' is required. Set it explicitly or deploy via Void so the platform-injected __VOID_PROJECT_SLUG and __VOID_EMAIL_DOMAIN can default it...`. In dev the plugin injects it. Fix: `src/email-sender.ts` exports `EMAIL_FROM` (no imports), used by both `void.config.ts` and the cron's `sendEmail({ from: EMAIL_FROM, ... })`.
2. `createEmailTestHarness` stores `to` as `[{ email }]` objects, not strings.
3. Vitest loads `voidPlugin()` from `vite.config.ts`, so a test run also prints `[void] AI requires authentication...`. Harmless.
4. `better-sqlite3` has no bundled types. Added `@types/better-sqlite3@9.6.0`.
5. Pinned Durable State names (`name: 'board-feed'`, `name: 'summary-quota'`, the values `void info` suggested). Because they equal the inferred names, the class names, bindings and `void.lock.json` didn't change, and the local feed kept its state (seq continued and replay still worked).
6. Shell env vs `.env`: the docs say "shell values override" `.env` for local tooling, but for the preview Worker's runtime env only `.env` worked.

7. **Fresh checkout: `void prepare` needs two runs before `tsc` passes** (found by checking out every tag in a fresh clone). After `rm -rf .void && npx void prepare`, `.void/better-auth-schema.ts` exists but `.void/tsconfig.json`'s `paths` are `['@schema', '@schema/*', 'void/db', 'void/queues', 'void/routes']`, with **no `@auth-schema`**. `tsc` then fails with `TS2307: Cannot find module '@auth-schema'` in `db/schema.ts`, `src/lib/boards.ts` and so on. A second `npx void prepare` adds the mapping and `tsc` passes. It looks like the auth schema is generated after the tsconfig paths are computed. Workaround: `"postinstall": "void prepare && void prepare"` (from ch21 on). `vite dev` / `vite build` are unaffected (both passed on every tag from a fresh clone). Older tags: `npm run typecheck` runs a second prepare after the postinstall one, so it passes.

### Tag verification (fresh clone, every tag)

`scratchpad/verify-tags.sh`: `git clone`, then for each tag `git clean -fdx -e node_modules`, `npm ci`, `tsc`, `vitest run`, `vite build`, `void db migrate`, boot `vite` and `GET /`:

```
ch13: npm ci ok | tsc ok | tests (no tests)       | build ok | dev GET / 200
ch14: npm ci ok | tsc ok | tests 13 passed (13)   | build ok | dev GET / 200
ch15: npm ci ok | tsc FAIL* | tests 13 passed (13) | build ok | dev GET / 200
ch16: npm ci ok | tsc FAIL* | tests 15 passed (15) | build ok | dev GET / 200
ch17: npm ci ok | tsc FAIL* | tests 15 passed (15) | build ok | dev GET / 200
ch18-spikes: npm ci ok | tsc FAIL* | tests 18 passed (18) | build ok | dev GET / 200
ch18: npm ci ok | tsc FAIL* | tests 18 passed (18) | build ok | dev GET / 200
ch19: npm ci ok | tsc FAIL* | tests 26 passed (26) | build ok | dev GET / 200
ch20: npm ci ok | tsc FAIL* | tests 31 passed (31) | build ok | dev GET / 200
ch21: npm ci ok | tsc FAIL* | tests 44 passed (44) | build ok | dev GET / 200
* plain `tsc` straight after `npm ci`: gotcha 7. Passes after a second `void prepare`.
```

After the postinstall fix, a fresh clone of the final `ch21` gives `npm ci ok`, `tsc` exit 0 and `44 passed`. I left the older tags as they were. The README tells readers to run `npx void prepare` once more on those.

### Production checklist

- [ ] **Sender address:** change `EMAIL_FROM` in `src/email-sender.ts` to an address on a domain in your Cloudflare account. Run `npx void email setup --platform cloudflare`. Email sending to arbitrary users needs Workers Paid (per Void's docs). Without setup, `sendEmail` returns `BINDING_MISSING` and the cron logs `digest.failed` without crashing.
- [ ] **Migrations committed and drift-free:** `npx void db generate` prints `No schema changes, nothing to migrate` (verified). Auth tables are in the same migration.
- [ ] **`void.lock.json` committed** (Durable Object bindings + migration tags). Never reorder or delete its DO migration entries after a deploy.
- [ ] **Durable State names pinned** (done) before the first deploy.
- [ ] **Secrets:** `BETTER_AUTH_SECRET` is created by `void deploy` if missing. `AI_PROVIDER` defaults to `fake`. To use Workers AI: `npx void secret put AI_PROVIDER` (value `workers-ai`).
- [ ] **D1 read replication:** leave it off (the default for new databases). The board's read-after-write and live-update patterns assume primary reads. If you enable it, carry bookmarks (Void's D1 guide).
- [ ] **Auth rate limits:** Void applies Better Auth's defaults on Cloudflare (3 sign-ins / 10 s / IP per Worker instance). Consider `rateLimit: { storage: 'database' }` in `auth.ts` + `void db generate` for a shared count.
- [ ] **trustedOrigins:** the defaults (same origin) are right for this app. Add origins only if another frontend posts to it.
- [ ] **Uploads:** the 5 MB cap is enforced in the handler. R2 objects of a deleted *board* are orphaned (cards clean up their own). Add a sweep before this matters.
- [ ] **Queues:** no dead-letter queue. The consumer marks rows `failed` on the last attempt (done).
- [ ] **Live streams:** 5-minute server-side close plus Datastar `retry: 'always'`. Watch Durable Object duration costs (streams keep the board's object awake).
- [ ] **CPU limits:** the heaviest request is `columnPatches` per live viewer. Measure before raising `worker.limits.cpu_ms`.
- [ ] **Bundle size:** 243 KB gzip, well under the Workers limits.
- [ ] **Logs:** structured `void/log` lines: `live.open/close/error`, `attachment.*`, `digest.*`, `summary.*`.

### Deploy procedure (documented, NOT executed)

Nothing below was run. Commands come from `node_modules/void/docs/reference/cli/deploy.md`, `guide/deployment.md`, `reference/cli/database.md` and `integrations/cloudflare.md` for void 1.12.2.

```sh
# 0. Clean tree, everything passing
npm run check
npx void db status                     # local: applied, no pending
npx void db generate                   # must say "No schema changes"

# 1. First deploy to your own Cloudflare account
npx void deploy --platform cloudflare
#   - opens the browser to sign in (or uses CLOUDFLARE_API_TOKEN [+ CLOUDFLARE_ACCOUNT_ID])
#   - builds, provisions D1 / R2 / the queue / both Durable Object classes
#   - runs a read-only schema drift check (stops if a migration is missing)
#   - prints a D1 restore bookmark, then applies db/migrations/*.sql (app + auth tables)
#   - creates BETTER_AUTH_SECRET if missing
#   - saves platform: cloudflare in .void/project.json; prints the workers.dev URL
git add void.lock.json && git commit -m "Record deployed resources"

# 2. Email (optional, needs a domain in the account + Workers Paid)
npx void email setup --platform cloudflare
npx void deploy --platform cloudflare --require-email

# 3. Optional: real AI summaries
npx void secret put AI_PROVIDER        # value: workers-ai

# 4. Seed production? Don't: void db seed is local-only and resets the DB.
#    Create the first account through /sign-up.

# 5. Check it
npx void project status
npx void project logs
curl -I https://<worker>.<subdomain>.workers.dev/

# Later deploys
npx void db generate && git commit -am "migration"   # whenever db/schema.ts changes
npx void deploy --platform cloudflare
```

Rollback drill (also not executed):

```sh
npx void project rollback <deployId> --platform cloudflare   # code only
npx void db restore --bookmark <bookmark printed before migrations> --platform cloudflare
#   Rollback does NOT undo migrations. Restore discards writes after the bookmark.
#   Time Travel keeps 7 days (Free) / 30 days (Paid).
```

CI: `npx void init --github` writes a GitHub Actions workflow. Add a `CLOUDFLARE_API_TOKEN` repository secret (Workers Admin to create / Workers Editor to update, plus D1/R2/Queues permissions). Commit `void.lock.json` first, and pass `--require-email` once email is set up.

Durable Object caveat: adding, renaming or removing a DO class on an **existing** Worker may need `npx void deploy --platform cloudflare --atomic` (traffic switches before readiness checks, and you can't roll back across that migration). The first deploy creates both classes fresh.

### Not verified locally (the honest list for the whole build)

- Everything that needs a Cloudflare account: deploy, provisioning, remote migrations, secrets, `void project *`, rollback and restore, real D1/R2/Queues/Cron timing, real email delivery, Workers AI.
- Long-lived SSE behaviour on Cloudflare's edge (buffering, maximum duration, behaviour during deploys) and Durable Object costs.
- Whether Workers Free covers every binding this app uses (Queues and email in particular). Check current Cloudflare plan limits before deploying.


---

## First deploy (2026-12-01)

Run from this repo with Node 24.22.3, void 1.12.2, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in the environment (no browser login).

1. Pre-checks: `npm run check` passed, `npx void db status` showed the one migration applied locally, `npx void db generate` reported no schema changes.
2. `CI=1 npx void deploy --platform cloudflare`: built, saved a D1 restore point before migrating and printed `void db restore --platform cloudflare --bookmark=<id>`, applied 1 migration (the non-interactive run auto-confirmed the "database may not be available during the migration" prompt), uploaded and published, then reported "D1 migrations up to date", "1 cron job scheduled", "1 queue configured" and the `https://void-board.<subdomain>.workers.dev` URL.
3. The deploy wrote the account ID, the D1 database name and ID, and the R2 bucket into `void.lock.json`. Commit that file in your own project, as the docs say. This public repo ships the pre-deploy `void.lock.json` on purpose, so a fresh clone doesn't start from my account's resource record.

### Smoke test on Cloudflare

- `/` 200, signed-out `/boards` 302.
- Sign-up (Origin header + Datastar request) returned the redirect patch; creating a board returned the redirect patch to the new board; the board page returned 200.
- Live updates: two concurrent viewers on `/boards/<id>/live`, then a card POST (~0.44 s round trip from the client). Both streams received the new card as a patch with `id: 1`; a title of `Hello from the edge <b>&</b>` arrived escaped.
- Replay: reconnecting with `Last-Event-ID: 0` received exactly the missed update (`id: 1`), not a snapshot.

### Gotchas from the deploy

- Deploying with `--platform cloudflare` does not save a target. Afterwards `void project status` and `void project logs` answered "Not logged in. Run `void account login` first." Running `void connect --platform cloudflare` once fixed both.
- `void project status` then listed the live Worker version with 1 migration.
- `void project logs` is a live tail. A request the app answered with a 404 page still shows as `ok`, because the Worker didn't throw.
- `void init --github` also needs the saved target; without it: "No Void platform connected." With it, it writes `.github/workflows/void-deploy.yml` (Node `lts/*`, `npm ci`, `npx void deploy --platform cloudflare`, secret `CLOUDFLARE_API_TOKEN`).

### Still not verified

Real email (`void email setup` not run), real Workers AI (the fake provider is the default), the rollback drill, and how long SSE streams last on Cloudflare's edge and across deploys.
