import type { SummaryInput, Summarizer } from './summarizer';

/**
 * A deterministic stand-in for local development and tests. It "summarizes" by
 * quoting the first sentence of each comment, streamed a word at a time.
 */
export function fakeSummarizer(options: { delayMs?: number } = {}): Summarizer {
  const delayMs = options.delayMs ?? 25;
  return {
    name: 'fake',
    async *stream(input: SummaryInput, signal?: AbortSignal) {
      const people = [...new Set(input.comments.map((c) => c.author))];
      const points = input.comments.map((c) => c.body.split(/(?<=[.!?])\s/)[0]);
      const text = input.comments.length
        ? `${input.comments.length} comments from ${people.join(' and ')}. ${points.join(' ')}`
        : 'No comments yet.';
      for (const word of text.split(' ')) {
        if (signal?.aborted) return;
        if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
        yield `${word} `;
      }
    },
  };
}
