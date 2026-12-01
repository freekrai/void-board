import { defineHandler } from 'void';
import { requireAuth } from 'void/auth';
import { storage } from 'void/storage';
import { getAttachmentForUser } from '../../src/lib/attachments';

export const GET = defineHandler(async (c) => {
  const user = requireAuth(c, { throwRedirect: '/sign-in' });
  const attachment = await getAttachmentForUser(c.req.param('attachmentId') ?? '', user.id);
  if (!attachment) return c.notFound();
  const object = await storage.get(attachment.storageKey);
  if (!object) return c.notFound();

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  // Uploaded files may contain HTML or script: never let them render as a page here.
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
  headers.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(attachment.filename)}`);
  headers.set('Cache-Control', 'private, no-store');
  return new Response(object.body, { headers });
});
