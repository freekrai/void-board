import { ai } from 'void/ai';
import { readSse } from '../live/sse-reader';
import { summaryMessages, type SummaryInput, type Summarizer } from './summarizer';

export const SUMMARY_MODEL = '@cf/meta/llama-3.1-8b-instruct-fast';

/** Pull the text out of one Workers AI stream frame (two shapes seen in the wild). */
export function tokenFromFrame(data: string): string | null {
  if (data === '[DONE]') return null;
  const parsed = JSON.parse(data) as { response?: string; choices?: Array<{ delta?: { content?: string } }> };
  return parsed.response ?? parsed.choices?.[0]?.delta?.content ?? '';
}

export function workersAiSummarizer(): Summarizer {
  return {
    name: 'workers-ai',
    async *stream(input: SummaryInput, signal?: AbortSignal) {
      // Rejects with UsageLimit (void/limits) when the account or platform is over quota.
      const body = (await ai.run(SUMMARY_MODEL, {
        messages: summaryMessages(input),
        max_tokens: 200,
        stream: true,
      })) as ReadableStream<Uint8Array>;
      for await (const frame of readSse(body, signal)) {
        const token = tokenFromFrame(frame.data);
        if (token === null) return;
        if (token) yield token;
      }
    },
  };
}
