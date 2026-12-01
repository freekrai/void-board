import type { JSX } from 'hono/jsx/jsx-runtime';

/** Hono JSX -> HTML string (JSX escapes text and attributes for us). */
export async function render(node: JSX.Element): Promise<string> {
  return String(await node);
}
