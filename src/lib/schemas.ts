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

export const BoardSchema = v.object({
  name: v.pipe(v.string(), v.trim(), v.nonEmpty('Give the board a name.'), v.maxLength(80, 'Keep it under 80 characters.')),
});

export const NewCardSchema = v.object({
  column: v.picklist(['todo', 'doing', 'done'], 'Unknown column.'),
  title: v.pipe(v.string(), v.trim(), v.nonEmpty('A card needs a title.'), v.maxLength(200, 'Keep titles under 200 characters.')),
});

export const EditCardSchema = v.object({
  title: v.pipe(v.string(), v.trim(), v.nonEmpty('A card needs a title.'), v.maxLength(200, 'Keep titles under 200 characters.')),
  description: v.pipe(v.string(), v.trim(), v.maxLength(5000, 'Keep descriptions under 5000 characters.')),
});

export const MoveQuerySchema = v.union([
  v.object({ to: v.picklist(['todo', 'doing', 'done']) }),
  v.object({ dir: v.picklist(['up', 'down']) }),
]);

export const CommentSchema = v.object({
  body: v.pipe(v.string(), v.trim(), v.nonEmpty('Write something first.'), v.maxLength(2000, 'Keep comments under 2000 characters.')),
});

export const MemberSchema = v.object({ email });
