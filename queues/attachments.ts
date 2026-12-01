import { defineQueue } from 'void';
import { logger } from 'void/log';
import { storage } from 'void/storage';
import { describe, finishAttachment, getAttachment, sniffMatches } from '../src/lib/attachments';

export type AttachmentJob = { attachmentId: string };

export const maxRetries = 3;
export const retryDelay = 10;

// Cloudflare Queues retries a failed message up to maxRetries times and then
// drops it (Void configures no dead-letter queue), so the last attempt marks
// the attachment as failed instead of leaving it pending forever.
export default defineQueue<AttachmentJob>(async (batch) => {
  for (const message of batch.messages) {
    const { attachmentId } = message.body;
    const log = logger.child({ queue: 'attachments', attachmentId, attempt: message.attempts });
    try {
      const attachment = await getAttachment(attachmentId);
      if (!attachment) {
        log.warn('attachment.missing');
        message.ack();
        continue;
      }
      const object = await storage.get(attachment.storageKey);
      if (!object) throw new Error('object missing from storage');
      const bytes = new Uint8Array(await object.arrayBuffer());

      if (!sniffMatches(bytes, attachment.contentType)) {
        await finishAttachment(attachmentId, { status: 'failed', preview: "Contents don't match the file type." });
        log.warn('attachment.rejected', { contentType: attachment.contentType });
      } else {
        await finishAttachment(attachmentId, { status: 'ready', preview: describe(bytes, attachment.contentType) });
        log.info('attachment.ready', { bytes: bytes.length });
      }
      message.ack();
    } catch (error) {
      log.error('attachment.error', { error: String(error) });
      if (message.attempts > maxRetries) {
        await finishAttachment(attachmentId, { status: 'failed', preview: 'Processing failed.' });
        message.ack();
      } else {
        message.retry({ delaySeconds: retryDelay });
      }
    }
  }
});
