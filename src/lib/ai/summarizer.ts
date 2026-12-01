export type SummaryInput = {
  title: string;
  comments: Array<{ author: string; body: string }>;
};

/** Anything that can stream a summary, token by token. */
export interface Summarizer {
  readonly name: string;
  stream(input: SummaryInput, signal?: AbortSignal): AsyncIterable<string>;
}

export function summaryMessages(input: SummaryInput) {
  const thread = input.comments.map((c) => `${c.author}: ${c.body}`).join('\n');
  return [
    {
      role: 'system' as const,
      content:
        'You summarize discussion threads on a team task board. Reply with 2-3 short sentences: what was decided and what is still open. Plain text, no lists, no preamble.',
    },
    { role: 'user' as const, content: `Card: ${input.title}\n\nComments:\n${thread}` },
  ];
}
