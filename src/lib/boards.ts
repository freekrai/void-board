import { boardMembers, boards, cards, comments, COLUMNS, type Column } from '@schema';
import { userTable } from '@auth-schema';
import { and, asc, desc, eq, gt, lt, max } from 'void/db';
import { db } from 'void/db';

const STEP = 1000;

export async function listBoardsForUser(userId: string) {
  return db
    .select({ id: boards.id, name: boards.name, role: boardMembers.role })
    .from(boards)
    .innerJoin(boardMembers, eq(boardMembers.boardId, boards.id))
    .where(eq(boardMembers.userId, userId))
    .orderBy(desc(boards.createdAt));
}

export async function createBoard(userId: string, name: string) {
  const [board] = await db.insert(boards).values({ name, ownerId: userId }).returning();
  await db.insert(boardMembers).values({ boardId: board.id, userId, role: 'owner' });
  return board;
}

/** The board, if this user is a member. */
export async function getBoardForUser(boardId: string, userId: string) {
  const [row] = await db
    .select({ id: boards.id, name: boards.name, ownerId: boards.ownerId })
    .from(boards)
    .innerJoin(boardMembers, eq(boardMembers.boardId, boards.id))
    .where(and(eq(boards.id, boardId), eq(boardMembers.userId, userId)));
  return row ?? null;
}

export async function listMembers(boardId: string) {
  return db
    .select({ id: userTable.id, name: userTable.name, email: userTable.email, role: boardMembers.role })
    .from(boardMembers)
    .innerJoin(userTable, eq(userTable.id, boardMembers.userId))
    .where(eq(boardMembers.boardId, boardId))
    .orderBy(asc(userTable.name));
}

export async function addMemberByEmail(boardId: string, email: string) {
  const [user] = await db.select().from(userTable).where(eq(userTable.email, email));
  if (!user) return null;
  await db.insert(boardMembers).values({ boardId, userId: user.id }).onConflictDoNothing();
  return user;
}

export async function listCards(boardId: string, column?: Column) {
  return db
    .select()
    .from(cards)
    .where(column ? and(eq(cards.boardId, boardId), eq(cards.column, column)) : eq(cards.boardId, boardId))
    .orderBy(asc(cards.position));
}

export async function getCard(boardId: string, cardId: string) {
  const [card] = await db
    .select()
    .from(cards)
    .where(and(eq(cards.id, cardId), eq(cards.boardId, boardId)));
  return card ?? null;
}

async function nextPosition(boardId: string, column: Column) {
  const [row] = await db
    .select({ top: max(cards.position) })
    .from(cards)
    .where(and(eq(cards.boardId, boardId), eq(cards.column, column)));
  return (row?.top ?? 0) + STEP;
}

export async function createCard(boardId: string, userId: string, column: Column, title: string) {
  const position = await nextPosition(boardId, column);
  const [card] = await db
    .insert(cards)
    .values({ boardId, column, title, position, createdBy: userId })
    .returning();
  return card;
}

export async function updateCard(boardId: string, cardId: string, data: { title: string; description: string }) {
  const [card] = await db
    .update(cards)
    .set(data)
    .where(and(eq(cards.id, cardId), eq(cards.boardId, boardId)))
    .returning();
  return card ?? null;
}

export async function deleteCard(boardId: string, cardId: string) {
  const [card] = await db
    .delete(cards)
    .where(and(eq(cards.id, cardId), eq(cards.boardId, boardId)))
    .returning();
  return card ?? null;
}

export type Move = { to: Column } | { dir: 'up' | 'down' };

/** Move a card to another column (to the bottom) or one slot up/down. Returns touched columns. */
export async function moveCard(boardId: string, cardId: string, move: Move) {
  const card = await getCard(boardId, cardId);
  if (!card) return null;

  if ('to' in move) {
    if (move.to === card.column) return { card, columns: [card.column] };
    const position = await nextPosition(boardId, move.to);
    await db.update(cards).set({ column: move.to, position }).where(eq(cards.id, card.id));
    return { card, columns: [card.column, move.to] };
  }

  const before = move.dir === 'up';
  const [neighbour] = await db
    .select()
    .from(cards)
    .where(
      and(
        eq(cards.boardId, boardId),
        eq(cards.column, card.column),
        before ? lt(cards.position, card.position) : gt(cards.position, card.position),
      ),
    )
    .orderBy(before ? desc(cards.position) : asc(cards.position))
    .limit(1);
  if (neighbour) {
    // Swap positions in one D1 batch so readers never see a half-done move.
    await db.batch([
      db.update(cards).set({ position: neighbour.position }).where(eq(cards.id, card.id)),
      db.update(cards).set({ position: card.position }).where(eq(cards.id, neighbour.id)),
    ]);
  }
  return { card, columns: [card.column] };
}

export async function listComments(cardId: string) {
  return db
    .select({ id: comments.id, body: comments.body, createdAt: comments.createdAt, author: userTable.name })
    .from(comments)
    .leftJoin(userTable, eq(userTable.id, comments.authorId))
    .where(eq(comments.cardId, cardId))
    .orderBy(asc(comments.createdAt));
}

export async function addComment(cardId: string, authorId: string, body: string) {
  const [comment] = await db.insert(comments).values({ cardId, authorId, body }).returning();
  return comment;
}

export function isColumn(value: unknown): value is Column {
  return COLUMNS.includes(value as Column);
}
