import { defineHandler } from 'void';
import { getAuth } from 'void/auth';
import { datastarResponse, redirect } from '../../src/lib/datastar';

export const POST = defineHandler(async (c) => {
  await getAuth(c).api.signOut({ headers: c.req.raw.headers });
  return datastarResponse(redirect('/'));
});
