import { defineConfig } from 'vite';
import { voidPlugin } from 'void';

export default defineConfig({
  // Route files are .tsx; compile their JSX with Hono's runtime, not React's.
  oxc: { jsx: { runtime: 'automatic', importSource: 'hono/jsx' } },
  plugins: [voidPlugin()],
});
