import { describe, expect, it, vi } from 'vitest';
import { fakeSummarizer } from '../src/lib/ai/fake';
import { summaryMessages } from '../src/lib/ai/summarizer';

// Workers AI has no local simulator, so feed the provider a stream shaped like
// the one ai.run(..., { stream: true }) returns.
const run = vi.fn();
vi.mock('void/ai', () => ({ ai: { run: (...args: unknown[]) => run(...args) } }));
const { tokenFromFrame, workersAiSummarizer, SUMMARY_MODEL } = await import('../src/lib/ai/workers-ai');

const sse = (...frames: string[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      for (const frame of frames) controller.enqueue(new TextEncoder().encode(`data: ${frame}\n\n`));
      controller.close();
    },
  });

const input = {
  title: 'Write the launch post',
  comments: [
    { author: 'Grace', body: 'Lead with the demo. It sells itself.' },
    { author: 'Ada', body: 'Agreed.' },
  ],
};

async function collect(stream: AsyncIterable<string>) {
  let text = '';
  for await (const token of stream) text += token;
  return text;
}

describe('fakeSummarizer', () => {
  it('is deterministic and needs no network', async () => {
    const text = await collect(fakeSummarizer({ delayMs: 0 }).stream(input));
    expect(text.trim()).toBe('2 comments from Grace and Ada. Lead with the demo. Agreed.');
  });

  it('stops when the signal aborts', async () => {
    const controller = new AbortController();
    const tokens: string[] = [];
    for await (const token of fakeSummarizer({ delayMs: 0 }).stream(input, controller.signal)) {
      tokens.push(token);
      controller.abort();
    }
    expect(tokens).toHaveLength(1);
  });
});

describe('workersAiSummarizer', () => {
  it('parses both stream shapes and stops at [DONE]', () => {
    expect(tokenFromFrame('{"response":"Hel"}')).toBe('Hel');
    expect(tokenFromFrame('{"choices":[{"delta":{"content":"lo"}}]}')).toBe('lo');
    expect(tokenFromFrame('[DONE]')).toBeNull();
  });

  it('streams tokens from ai.run', async () => {
    run.mockResolvedValueOnce(sse('{"response":"The team "}', '{"response":"agreed."}', '[DONE]'));
    expect(await collect(workersAiSummarizer().stream(input))).toBe('The team agreed.');
    expect(run).toHaveBeenCalledWith(SUMMARY_MODEL, {
      messages: summaryMessages(input),
      max_tokens: 200,
      stream: true,
    });
  });

  it('passes UsageLimit through to the caller', async () => {
    const { UsageLimit } = await import('void/limits');
    run.mockRejectedValueOnce(new UsageLimit({ resource: 'ai', reason: 'monthly_quota', message: 'Out of neurons' }));
    await expect(collect(workersAiSummarizer().stream(input))).rejects.toBeInstanceOf(UsageLimit);
  });
});
