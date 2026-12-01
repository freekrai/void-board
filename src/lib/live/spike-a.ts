import type { CloudContext } from 'void';
import { live } from '../../live';
import type { BoardNotice } from './notices';
import { readSse } from './sse-reader';

export async function publishViaLive(boardId: string, notice: BoardNotice) {
  await live.publish(`board:${boardId}`, notice, { type: 'board' });
}

// live.connect()/control() read the connection ID and the subscribe operations
// from ctx.req.raw, and there's no server-side subscribe API. To subscribe on
// the viewer's behalf we hand them a minimal context with a request we built.
function contextFor(c: CloudContext, request: Request) {
  return { req: { raw: request }, env: c.env, get: (key: string) => c.get(key as never) } as unknown as CloudContext;
}

/** Open a void/live connection subscribed to one board; yields its notices. */
export async function subscribeViaLive(c: CloudContext, boardId: string, signal: AbortSignal) {
  const connectionId = crypto.randomUUID();
  const url = new URL(`/live?connectionId=${connectionId}`, c.req.url);
  const upstream = await live.connect(contextFor(c, new Request(url)));
  if (!upstream.ok || !upstream.body) throw new Error(`live.connect failed: ${upstream.status}`);

  const control = await live.control(
    contextFor(
      c,
      new Request(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          connectionId,
          operations: [{ kind: 'subscribe', id: 'board', topic: `board:${boardId}` }],
        }),
      }),
    ),
  );
  const result = (await control.json()) as { accepted: boolean; results?: Array<{ ok: boolean }> };
  if (!result.accepted || !result.results?.[0]?.ok) {
    await upstream.body.cancel();
    throw new Error(`live.control failed: ${JSON.stringify(result)}`);
  }

  return (async function* () {
    for await (const frame of readSse(upstream.body!, signal)) {
      if (frame.event !== 'message') continue;
      const envelope = JSON.parse(frame.data) as { data: BoardNotice };
      yield envelope.data;
    }
  })();
}
