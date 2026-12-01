import { defineConfig } from 'void/config';

export default defineConfig({
  routing: {
    typedRoutes: true,
  },
  // Default sender for sendEmail. Locally, mail goes to the dev inbox. Before a
  // real deploy, change this to an address on a domain in your Cloudflare account.
  email: {
    from: 'Void Board <digest@example.com>',
  },
  worker: {
    compatibility_date: '2026-02-24',
  },
});
