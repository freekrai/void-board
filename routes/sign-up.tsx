import { defineHandler } from 'void';
import { getUser } from 'void/auth';
import { AuthForm } from '../src/views/auth';
import { Layout } from '../src/views/layout';

export const GET = defineHandler((c) => {
  if (getUser()) return c.redirect('/boards');
  return c.html(
    <Layout title="Sign up">
      <h1>Create an account</h1>
      <AuthForm
        action="/auth/sign-up"
        submit="Sign up"
        fields={[
          { name: 'name', label: 'Name', type: 'text', autocomplete: 'name' },
          { name: 'email', label: 'Email', type: 'email', autocomplete: 'email' },
          { name: 'password', label: 'Password', type: 'password', autocomplete: 'new-password' },
        ]}
      />
      <p class="muted">
        Have an account? <a href="/sign-in">Sign in</a>
      </p>
    </Layout>,
  );
});
