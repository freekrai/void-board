import { HTTPException } from 'hono/http-exception';
import { defineHandler } from 'void';
import { logger } from 'void/log';
import { UsageLimit } from 'void/limits';
import { eventStream } from 'void/sse';
import { SummaryQuota } from '../../../../../durable-objects/summary-quota';
import { getSummarizer } from '../../../../../src/lib/ai';
import { getCard, listComments } from '../../../../../src/lib/boards';
import { patchElements } from '../../../../../src/lib/datastar';
import { requireBoard } from '../../../../../src/lib/guard';
import { render } from '../../../../../src/lib/render';

export const SUMMARIES_PER_HOUR = 10;

const Summary = ({ text, note }: { text: string; note?: string }) => (
  <div id="summary" class="panel">
    <h3>Summary</h3>
    <p>{text}</p>
    {note ? <p class="muted">{note}</p> : null}
  </div>
);

async function takeQuota(userId: string) {
  const result = await SummaryQuota.get(userId).take(SUMMARIES_PER_HOUR, 60 * 60_000);
  if (!result.ok) throw new UsageLimit({
      resource: 'ai',
      reason: 'rate_limit',
      message: 'Summary limit reached for this hour.',
      retryAt: result.retryAt,
    });
}

export const POST = defineHandler(async (c) => {
  const { user, board } = await requireBoard(c);
  const card = await getCard(board.id, c.req.param('cardId') ?? '');
  if (!card) throw new HTTPException(404, { message: 'Card not found' });

  const comments = await listComments(card.id);
  const summarizer = getSummarizer();
  const log = logger.child({ summary: card.id, provider: summarizer.name });

  return eventStream(
    async (stream) => {
      const send = async (text: string, note?: string) =>
        stream.send(patchElements(await render(<Summary text={text} note={note} />)));
      try {
        await takeQuota(user.id);
        await send('…', `Summarizing ${comments.length} comments`);
        let text = '';
        const started = Date.now();
        for await (const token of summarizer.stream(
          { title: card.title, comments: comments.map((c) => ({ author: c.author ?? 'Someone', body: c.body })) },
          stream.signal,
        )) {
          text += token;
          await send(text.trim(), 'Writing…');
        }
        await send(text.trim(), `Summarized by ${summarizer.name} in ${Date.now() - started} ms`);
        log.info('summary.done', { chars: text.length });
      } catch (error) {
        if (error instanceof UsageLimit) {
          const at = error.retryAt ? ` Try again after ${error.retryAt.slice(11, 16)} UTC.` : '';
          await send('', `You've used your ${SUMMARIES_PER_HOUR} summaries for this hour.${at}`);
          return;
        }
        if (stream.signal.aborted) return;
        log.error('summary.error', { error: String(error) });
        await send('', 'Summarizing failed. Try again in a moment.');
      }
    },
    { signal: c.req.raw.signal },
  );
});
