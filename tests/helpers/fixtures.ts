import { boardMembers, boards, cards } from '@schema';
import { userTable } from '@auth-schema';
import type { createTestDb } from './test-db';

type TestDb = ReturnType<typeof createTestDb>;

export const ada = { id: 'user-ada', name: 'Ada', email: 'ada@example.com' };
export const mallory = { id: 'user-mallory', name: 'Mallory', email: 'mallory@example.com' };

export async function seed(db: TestDb) {
  const now = new Date();
  await db.insert(userTable).values(
    [ada, mallory].map((u) => ({ ...u, emailVerified: true, createdAt: now, updatedAt: now })),
  );
  const [board] = await db.insert(boards).values({ id: 'board-1', name: 'Launch plan', ownerId: ada.id }).returning();
  await db.insert(boardMembers).values({ boardId: board.id, userId: ada.id, role: 'owner' });
  const [card] = await db
    .insert(cards)
    .values({ id: 'card-1', boardId: board.id, column: 'todo', position: 1000, title: 'First card' })
    .returning();
  return { board, card };
}

/** What a Void request has once its auth middleware has run. */
export function asUser(user: typeof ada | null) {
  return { ...user, emailVerified: true, createdAt: new Date(), updatedAt: new Date() };
}
