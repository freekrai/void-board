import type { Attachment } from '@schema';

const kb = (bytes: number) => (bytes < 1024 ? `${bytes} B` : `${Math.round(bytes / 1024)} KB`);

export function AttachmentList({
  boardId,
  cardId,
  items,
  error,
}: {
  boardId: string;
  cardId: string;
  items: Attachment[];
  error?: string;
}) {
  const url = `/boards/${boardId}/cards/${cardId}/attachments`;
  const pending = items.some((a) => a.status === 'pending');
  return (
    <div id={`attachments-${cardId}`}>
      <h3>Attachments</h3>
      {/* While the queue works, poll for the result. */}
      <ul class="list" {...(pending ? { 'data-on-interval__duration.1s': `@get('${url}')` } : {})}>
        {items.map((a) => (
          <li>
            <a href={`/attachments/${a.id}`}>{a.filename}</a> <span class="muted">{kb(a.size)} · {a.status}</span>
            {a.preview ? <div class="muted">{a.preview}</div> : null}
          </li>
        ))}
      </ul>
      <form data-on:submit={`@post('${url}', {contentType: 'form'})`} enctype="multipart/form-data">
        <input type="file" name="file" accept="image/png,image/jpeg,image/gif,image/webp,application/pdf,text/plain,text/markdown,text/csv" />
        <p class="error">{error ?? ''}</p>
        <button type="submit">Upload</button>
      </form>
    </div>
  );
}
