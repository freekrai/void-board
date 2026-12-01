# Void Board

A small team board built with [Void](https://void.cloud) on Cloudflare Workers, rendered with Hono JSX and made interactive with [Datastar](https://data-star.dev). It's the companion app for Part 2 of the *Mastering Void* field guide on rogerstringer.com.

Each guide chapter has a git tag (`ch13` to `ch21`). Check one out to see the app as it stood at the end of that chapter.

## Requirements

- Node.js `^24.22.0 || >=26.12.0` (the repo pins `24.22.3` in `.nvmrc`)
- npm 11+ (the `allowScripts` field in `package.json` approves the native install scripts Void needs)

## Run it

```sh
npm install          # also runs `void prepare`
npm run dev          # http://localhost:5173
```

There is no `void dev` command. The dev server is Vite with `voidPlugin()`, running your Worker in Miniflare.

## Other commands

```sh
npm test             # Vitest
npm run build        # production build into .cloudflare/output
npm run typecheck    # void prepare && tsc --noEmit
```

## Layout

```
routes/        HTTP routes (file-based, Hono under the hood)
src/           shared code: views (Hono JSX), helpers
public/        static files, including the vendored Datastar bundle
```

## License

MIT, see [LICENSE](./LICENSE).
