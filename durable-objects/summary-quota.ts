// A fixed-window counter per user: N summaries per window.
import { defineDurableState } from 'void/durable';

export const SummaryQuota = defineDurableState({
  // Pinned so moving or renaming this file keeps the deployed object's storage.
  name: 'summary-quota',
  initialState: { windowStart: 0, used: 0 },
  methods: {
    take(context, limit: number, windowMs: number) {
      const now = Date.now();
      if (now - context.state.windowStart >= windowMs) context.state = { windowStart: now, used: 0 };
      if (context.state.used >= limit) {
        return { ok: false as const, retryAt: new Date(context.state.windowStart + windowMs).toISOString() };
      }
      context.state.used += 1;
      return { ok: true as const, remaining: limit - context.state.used };
    },
  },
});

export default SummaryQuota;
