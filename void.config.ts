import { defineConfig } from 'void/config';
import { EMAIL_FROM } from './src/email-sender';

export default defineConfig({
  routing: {
    typedRoutes: true,
  },
  // Selects the mail domain for `void email setup` on a direct Cloudflare deploy.
  email: {
    from: EMAIL_FROM,
  },
  worker: {
    compatibility_date: '2026-02-24',
  },
});
