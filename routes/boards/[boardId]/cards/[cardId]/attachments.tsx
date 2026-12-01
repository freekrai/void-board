import { HTTPException } from 'hono/http-exception';
import { defineHandler } from 'void';
import { queues } from 'void/queues';
import { storage } from 'void/storage';
import { checkUpload, createAttachment, listAttachments, MAX_BYTES, storageKey } from '../../../../../src/lib/attachments';
import { getCard } from '../../../../../src/lib/boards';
import { datastarResponse, patchElements } from '../../../../../src/lib/datastar';
import { requireBoard } from '../../../../../src/lib/guard';
import { render } from '../../../../../src/lib/render';
import { AttachmentList } from '../../../../../src/views/attachments';

async function loadCard(c: Parameters<typeof requireBoard>[0]) {
  const { user, board } = await requireBoard(c);
  const card = await getCard(board.id, c.req.param('cardId') ?? '');
  if (!card) throw new HTTPException(404, { message: 'Card not found' });
  return { user, board, card };
}

async function listPatch(boardId: string, cardId: string, error?: string) {
  const items = await listAttachments(cardId);
  return datastarResponse(patchElements(await render(<AttachmentList boardId={boardId} cardId={cardId} items={items} error={error} />)));
}

export const GET = defineHandler(async (c) => {
  const { board, card } = await loadCard(c);
  return listPatch(board.id, card.id);
});

export const POST = defineHandler(async (c) => {
  const { user, board, card } = await loadCard(c);

  // Refuse obviously oversized bodies before buffering them.
  const declared = Number(c.req.header('content-length') ?? 0);
  if (declared > MAX_BYTES + 64 * 1024) return listPatch(board.id, card.id, 'Files can be at most 5 MB.');

  const check = checkUpload((await c.req.parseBody()).file);
  if (!check.ok) return listPatch(board.id, card.id, check.error);

  const { file } = check;
  const key = storageKey(board.id, card.id);
  await storage.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type },
    customMetadata: { filename: file.name },
  });
  const attachment = await createAttachment({
    cardId: card.id,
    uploaderId: user.id,
    storageKey: key,
    filename: file.name.slice(0, 200),
    contentType: file.type,
    size: file.size,
  });
  await queues.attachments.send({ attachmentId: attachment.id });
  return listPatch(board.id, card.id);
});
