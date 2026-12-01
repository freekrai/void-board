import { defineHandler } from 'void';
import { getAuth } from 'void/auth';
import { authErrorCode, errorPatches } from '../../src/lib/auth-errors';
import { datastarResponse, redirect } from '../../src/lib/datastar';
import { SignInSchema } from '../../src/lib/schemas';
import { formFields, validate } from '../../src/lib/validate';

const FIELDS = ['email', 'password'];

export const POST = defineHandler(async (c) => {
  const input = validate(SignInSchema, formFields(await c.req.parseBody(), FIELDS));
  if (!input.ok) return datastarResponse(...errorPatches(FIELDS, input.errors));

  try {
    // Void forwards the session cookie this call sets onto our response.
    await getAuth(c).api.signInEmail({ body: input.value, headers: c.req.raw.headers });
  } catch (error) {
    if (!authErrorCode(error)) throw error;
    return datastarResponse(...errorPatches(FIELDS, { form: 'Wrong email or password.' }));
  }
  return datastarResponse(redirect('/boards'));
});
