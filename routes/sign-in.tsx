import { defineHandler } from 'void';
import { getUser } from 'void/auth';
import { AuthForm } from '../src/views/auth';
import { Layout } from '../src/views/layout';

export const GET = defineHandler((c) => {
  if (getUser()) return c.redirect('/boards');
  return c.html(
    <Layout title="Sign in">
      <h1>Sign in</h1>
      <AuthForm
        action="/auth/sign-in"
        submit="Sign in"
        fields={[
          { name: 'email', label: 'Email', type: 'email', autocomplete: 'email' },
          { name: 'password', label: 'Password', type: 'password', autocomplete: 'current-password' },
        ]}
      />
      <p class="muted">
        No account? <a href="/sign-up">Sign up</a>
      </p>
    </Layout>,
  );
});
