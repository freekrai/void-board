import { COLUMNS, type Attachment, type Card as CardRow, type Column } from '@schema';
import { AttachmentList } from './attachments';

export const COLUMN_LABELS: Record<Column, string> = { todo: 'To do', doing: 'Doing', done: 'Done' };

const cardUrl = (card: CardRow) => `/boards/${card.boardId}/cards/${card.id}`;

export function CardView({ card }: { card: CardRow }) {
  const url = cardUrl(card);
  const index = COLUMNS.indexOf(card.column);
  const left = COLUMNS[index - 1];
  const right = COLUMNS[index + 1];
  return (
    <article id={`card-${card.id}`} class="card">
      <h3>{card.title}</h3>
      {card.description ? <p class="muted">{card.description}</p> : null}
      <div class="actions">
        {left ? (
          <button title={`Move to ${COLUMN_LABELS[left]}`} data-on:click={`@post('${url}/move?to=${left}')`}>
            ←
          </button>
        ) : null}
        {right ? (
          <button title={`Move to ${COLUMN_LABELS[right]}`} data-on:click={`@post('${url}/move?to=${right}')`}>
            →
          </button>
        ) : null}
        <button title="Move up" data-on:click={`@post('${url}/move?dir=up')`}>
          ↑
        </button>
        <button title="Move down" data-on:click={`@post('${url}/move?dir=down')`}>
          ↓
        </button>
        <button data-on:click={`@get('${url}/edit')`}>Edit</button>
        <button data-on:click={`@get('${url}')`}>Open</button>
        <button class="danger" data-on:click={`confirm('Delete this card?') && @delete('${url}')`}>
          Delete
        </button>
      </div>
    </article>
  );
}

export function CardEditForm({ card, error }: { card: CardRow; error?: string }) {
  const url = cardUrl(card);
  return (
    <article id={`card-${card.id}`} class="card">
      <form data-on:submit={`@post('${url}', {contentType: 'form'})`}>
        <label for={`title-${card.id}`}>Title</label>
        <input id={`title-${card.id}`} name="title" value={card.title} maxlength={200} required />
        <label for={`description-${card.id}`}>Description</label>
        <textarea id={`description-${card.id}`} name="description" rows={3} maxlength={5000}>
          {card.description}
        </textarea>
        <p class="error">{error ?? ''}</p>
        <div class="actions">
          <button class="primary" type="submit">
            Save
          </button>
          <button type="button" data-on:click={`@get('${url}?view=card')`}>
            Cancel
          </button>
        </div>
      </form>
    </article>
  );
}

/** Just the card list and count: safe to patch into other viewers' pages. */
export function CardList({ column, cards }: { column: Column; cards: CardRow[] }) {
  return (
    <div id={`cards-${column}`} class="cards">
      {cards.map((card) => (
        <CardView card={card} />
      ))}
    </div>
  );
}

export function ColumnCount({ column, count }: { column: Column; count: number }) {
  return (
    <span id={`count-${column}`} class="muted">
      {count}
    </span>
  );
}

export function NewCardForm({ boardId, column, error }: { boardId: string; column: Column; error?: string }) {
  return (
    <form id={`new-card-${column}`} data-on:submit={`@post('/boards/${boardId}/cards', {contentType: 'form'})`}>
      <input type="hidden" name="column" value={column} />
      <input name="title" placeholder="Add a card" aria-label={`New card in ${COLUMN_LABELS[column]}`} maxlength={200} />
      <p class="error">{error ?? ''}</p>
    </form>
  );
}

export function BoardColumns({ boardId, cards }: { boardId: string; cards: CardRow[] }) {
  return (
    <div class="board">
      {COLUMNS.map((column) => {
        const inColumn = cards.filter((card) => card.column === column);
        return (
          <section class="column">
            <h2>
              {COLUMN_LABELS[column]} <ColumnCount column={column} count={inColumn.length} />
            </h2>
            <CardList column={column} cards={inColumn} />
            <NewCardForm boardId={boardId} column={column} />
          </section>
        );
      })}
    </div>
  );
}

type CommentRow = { id: string; body: string; author: string | null; createdAt: Date };

export function CommentItem({ comment }: { comment: CommentRow }) {
  return (
    <li id={`comment-${comment.id}`}>
      <strong>{comment.author ?? 'Someone'}</strong> <span class="muted">{comment.createdAt.toISOString().slice(0, 16).replace('T', ' ')}</span>
      <div>{comment.body}</div>
    </li>
  );
}

export function CardPanel({
  card,
  comments,
  attachments = [],
}: {
  card: CardRow;
  comments: CommentRow[];
  attachments?: Attachment[];
}) {
  const url = cardUrl(card);
  return (
    <section id="card-panel" class="panel">
      <h2>{card.title}</h2>
      {card.description ? <p>{card.description}</p> : null}
      <h3>Comments</h3>
      <ul id={`comments-${card.id}`} class="list">
        {comments.map((comment) => (
          <CommentItem comment={comment} />
        ))}
      </ul>
      <form id={`new-comment-${card.id}`} data-on:submit={`@post('${url}/comments', {contentType: 'form'})`}>
        <textarea name="body" rows={2} placeholder="Write a comment" maxlength={2000}></textarea>
        <p class="error"></p>
        <button type="submit">Comment</button>
      </form>
      <AttachmentList boardId={card.boardId} cardId={card.id} items={attachments} />
      <p>
        <button data-on:click={`@post('${url}/summary')`} data-indicator="summarizing" data-attr:disabled="$summarizing">
          Summarize comments
        </button>
      </p>
      <div id="summary"></div>
    </section>
  );
}
