import * as v from 'valibot';

const email = v.pipe(
  v.string(),
  v.trim(),
  v.toLowerCase(),
  v.nonEmpty('Email is required.'),
  v.email('Enter a valid email address.'),
);

export const SignInSchema = v.object({
  email,
  password: v.pipe(v.string(), v.nonEmpty('Password is required.')),
});

export const SignUpSchema = v.object({
  name: v.pipe(v.string(), v.trim(), v.nonEmpty('Name is required.'), v.maxLength(80, 'Keep it under 80 characters.')),
  email,
  password: v.pipe(
    v.string(),
    v.minLength(8, 'Use at least 8 characters.'),
    v.maxLength(128, 'Use at most 128 characters.'),
  ),
});
