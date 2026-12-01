import { html } from 'hono/html';
import { defineHandler } from 'void';
import { datastarResponse, patchElements, patchSignals, readSignals } from '../../src/lib/datastar';

type DemoSignals = { name: string; greetings: number };

export const POST = defineHandler(async (c) => {
  const signals = await readSignals<DemoSignals>(c.req.raw);
  const name = (signals.name ?? '').trim() || 'stranger';
  const greetings = (signals.greetings ?? 0) + 1;

  // hono/html escapes interpolations and keeps the template's newlines, so this
  // is genuinely multi-line HTML on the wire.
  const fragment = await html`<div id="greeting">
  <p>Hello, <strong>${name}</strong>!</p>
  <p class="muted">Rendered on the server at ${new Date().toISOString()}</p>
</div>`;

  return datastarResponse(patchElements(String(fragment)), patchSignals({ greetings }));
});
