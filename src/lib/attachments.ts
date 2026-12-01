import { attachments, boardMembers, cards, type Attachment } from '@schema';
import { and, asc, eq } from 'void/db';
import { db } from 'void/db';

export const MAX_BYTES = 5 * 1024 * 1024;

export const ALLOWED_TYPES: Record<string, string> = {
  'image/png': 'PNG image',
  'image/jpeg': 'JPEG image',
  'image/gif': 'GIF image',
  'image/webp': 'WebP image',
  'application/pdf': 'PDF',
  'text/plain': 'Text',
  'text/markdown': 'Markdown',
  'text/csv': 'CSV',
};

export type UploadCheck = { ok: true; file: File } | { ok: false; error: string };

export function checkUpload(value: unknown): UploadCheck {
  if (!(value instanceof File) || value.size === 0) return { ok: false, error: 'Choose a file first.' };
  if (value.size > MAX_BYTES) return { ok: false, error: 'Files can be at most 5 MB.' };
  if (!ALLOWED_TYPES[value.type]) return { ok: false, error: `Files of type "${value.type || 'unknown'}" aren't allowed.` };
  return { ok: true, file: value };
}

/** Keys are ours, never the uploaded filename. */
export const storageKey = (boardId: string, cardId: string) =>
  `attachments/${boardId}/${cardId}/${crypto.randomUUID()}`;

export async function createAttachment(row: typeof attachments.$inferInsert) {
  const [created] = await db.insert(attachments).values(row).returning();
  return created;
}

export async function listAttachments(cardId: string) {
  return db.select().from(attachments).where(eq(attachments.cardId, cardId)).orderBy(asc(attachments.createdAt));
}

/** The attachment, if the user is a member of its card's board. */
export async function getAttachmentForUser(id: string, userId: string) {
  const [row] = await db
    .select({ attachment: attachments })
    .from(attachments)
    .innerJoin(cards, eq(cards.id, attachments.cardId))
    .innerJoin(boardMembers, and(eq(boardMembers.boardId, cards.boardId), eq(boardMembers.userId, userId)))
    .where(eq(attachments.id, id));
  return row?.attachment ?? null;
}

export async function getAttachment(id: string): Promise<Attachment | null> {
  const [row] = await db.select().from(attachments).where(eq(attachments.id, id));
  return row ?? null;
}

export async function finishAttachment(id: string, data: { status: 'ready' | 'failed'; preview: string }) {
  await db.update(attachments).set(data).where(eq(attachments.id, id));
}

/** A one-line description of the file's contents, made by the queue consumer. */
export function describe(bytes: Uint8Array, contentType: string): string {
  if (contentType.startsWith('text/')) {
    const text = new TextDecoder().decode(bytes.subarray(0, 2048)).replace(/\s+/g, ' ').trim();
    return text.length > 200 ? `${text.slice(0, 200)}…` : text;
  }
  if (contentType === 'image/png' && bytes.length >= 24) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return `PNG image, ${view.getUint32(16)}×${view.getUint32(20)}`;
  }
  if (contentType === 'application/pdf') {
    const pages = new TextDecoder('latin1').decode(bytes).match(/\/Type\s*\/Page[^s]/g)?.length ?? 0;
    return pages ? `PDF, ${pages} page${pages === 1 ? '' : 's'}` : 'PDF';
  }
  return ALLOWED_TYPES[contentType] ?? 'File';
}

/** Does the file start the way its declared type says it should? */
export function sniffMatches(bytes: Uint8Array, contentType: string): boolean {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  switch (contentType) {
    case 'image/png':
      return starts(0x89, 0x50, 0x4e, 0x47);
    case 'image/jpeg':
      return starts(0xff, 0xd8, 0xff);
    case 'image/gif':
      return starts(0x47, 0x49, 0x46, 0x38);
    case 'image/webp':
      return starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57;
    case 'application/pdf':
      return starts(0x25, 0x50, 0x44, 0x46);
    default:
      return true; // text types: nothing reliable to sniff
  }
}
