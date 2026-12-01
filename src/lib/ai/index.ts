import { env } from 'void/env';
import { fakeSummarizer } from './fake';
import type { Summarizer } from './summarizer';
import { workersAiSummarizer } from './workers-ai';

export function getSummarizer(): Summarizer {
  return env.AI_PROVIDER === 'workers-ai' ? workersAiSummarizer() : fakeSummarizer();
}
