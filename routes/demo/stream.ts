import { html } from 'hono/html';
import { defineHandler } from 'void';
import { eventStream } from 'void/sse';
import { patchElements, patchSignals } from '../../src/lib/datastar';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const GET = defineHandler((c) =>
  eventStream(
    async (stream) => {
      await stream.send(patchElements('<ul id="ticks" class="list"></ul>'));
      for (let tick = 1; tick <= 5; tick++) {
        await sleep(300);
        const item = await html`<li>
  tick ${tick}
  <span class="muted">${new Date().toISOString()}</span>
</li>`;
        await stream.send(patchElements(String(item), { selector: '#ticks', mode: 'append' }));
        await stream.send(patchSignals({ ticks: tick }));
      }
    },
    { signal: c.req.raw.signal },
  ),
);
