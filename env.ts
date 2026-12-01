import { defineEnv, oneOf } from 'void/env';

export default defineEnv({
  // "fake" needs no Cloudflare account; "workers-ai" calls Workers AI (remote, metered).
  AI_PROVIDER: oneOf(['fake', 'workers-ai']).default('fake'),
});
