import { defineHandler } from 'void';
import { requireAuth } from 'void/auth';
import { Layout } from '../../src/views/layout';

export const GET = defineHandler((c) => {
  // Synchronous: Void resolved the session before this handler ran.
  const user = requireAuth(c, { throwRedirect: '/sign-in' });
  return c.html(
    <Layout title="Boards" user={user}>
      <h1>Your boards</h1>
      <p>Signed in as {user.email}.</p>
    </Layout>,
  );
});
