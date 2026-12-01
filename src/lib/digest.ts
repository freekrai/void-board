import { attachments, boardMembers, boards, cards, comments } from '@schema';
import { userTable } from '@auth-schema';
import { count, eq, gte } from 'void/db';
import { db } from 'void/db';

export type BoardActivity = {
  board: string;
  cardsChanged: string[];
  comments: number;
  attachments: number;
};

export type Digest = { to: string; name: string; subject: string; text: string };

/** Pure: turn one member's boards' activity into an email. Null when nothing happened. */
export function buildDigest(member: { name: string; email: string }, activity: BoardActivity[], day: Date): Digest | null {
  const active = activity.filter((a) => a.cardsChanged.length || a.comments || a.attachments);
  if (active.length === 0) return null;
  const date = day.toISOString().slice(0, 10);
  const lines = [`Hi ${member.name}, here's what changed on your boards in the 24 hours before ${date}.`, ''];
  for (const a of active) {
    lines.push(`${a.board}`);
    if (a.cardsChanged.length) lines.push(`  Cards changed (${a.cardsChanged.length}): ${a.cardsChanged.slice(0, 10).join(', ')}`);
    if (a.comments) lines.push(`  New comments: ${a.comments}`);
    if (a.attachments) lines.push(`  New attachments: ${a.attachments}`);
    lines.push('');
  }
  return { to: member.email, name: member.name, subject: `Void Board digest for ${date}`, text: lines.join('\n') };
}

/**
 * Activity since `since` for every board, keyed by board id. Three grouped
 * queries with a fixed number of parameters: D1 allows at most 100 bound
 * parameters per statement, so `inArray(cardIds)` breaks on a busy board.
 */
export async function loadActivity(since: Date): Promise<Map<string, BoardActivity>> {
  const [allBoards, changed, commentCounts, attachmentCounts] = await Promise.all([
    db.select({ id: boards.id, name: boards.name }).from(boards),
    db
      .select({ boardId: cards.boardId, title: cards.title })
      .from(cards)
      .where(gte(cards.updatedAt, since)),
    db
      .select({ boardId: cards.boardId, n: count() })
      .from(comments)
      .innerJoin(cards, eq(cards.id, comments.cardId))
      .where(gte(comments.createdAt, since))
      .groupBy(cards.boardId),
    db
      .select({ boardId: cards.boardId, n: count() })
      .from(attachments)
      .innerJoin(cards, eq(cards.id, attachments.cardId))
      .where(gte(attachments.createdAt, since))
      .groupBy(cards.boardId),
  ]);
  const result = new Map<string, BoardActivity>();
  for (const board of allBoards) {
    result.set(board.id, {
      board: board.name,
      cardsChanged: changed.filter((c) => c.boardId === board.id).map((c) => c.title),
      comments: commentCounts.find((r) => r.boardId === board.id)?.n ?? 0,
      attachments: attachmentCounts.find((r) => r.boardId === board.id)?.n ?? 0,
    });
  }
  return result;
}

export async function listMemberships() {
  return db
    .select({ boardId: boardMembers.boardId, name: userTable.name, email: userTable.email })
    .from(boardMembers)
    .innerJoin(userTable, eq(userTable.id, boardMembers.userId));
}
