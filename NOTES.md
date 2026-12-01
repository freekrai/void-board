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
