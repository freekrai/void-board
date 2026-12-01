import { defineHandler } from 'void';
import { getAuth } from 'void/auth';
import { authErrorCode, errorPatches } from '../../src/lib/auth-errors';
import { datastarResponse, redirect } from '../../src/lib/datastar';
import { SignUpSchema } from '../../src/lib/schemas';
import { formFields, validate } from '../../src/lib/validate';

const FIELDS = ['name', 'email', 'password'];

export const POST = defineHandler(async (c) => {
  const input = validate(SignUpSchema, formFields(await c.req.parseBody(), FIELDS));
  if (!input.ok) return datastarResponse(...errorPatches(FIELDS, input.errors));

  try {
    // signUpEmail also signs the new user in (sets the session cookie).
    await getAuth(c).api.signUpEmail({ body: input.value, headers: c.req.raw.headers });
  } catch (error) {
    const code = authErrorCode(error);
    if (!code) throw error;
    const message = code.startsWith('USER_ALREADY_EXISTS')
      ? 'That email already has an account.'
      : 'Could not create the account.';
    return datastarResponse(...errorPatches(FIELDS, { form: message }));
  }
  return datastarResponse(redirect('/boards'));
});
