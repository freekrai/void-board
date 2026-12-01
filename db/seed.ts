import { randomBytes, scrypt } from 'node:crypto';
import { accountTable, userTable } from '@auth-schema';
import { defineSeed } from 'void/seed';

export const SEED_PASSWORD = 'correct-horse-battery';

// Matches the password format Void's auth uses (void 1.12.2):
// scrypt N=16384 r=16 p=1, 64-byte key, stored as "<salt hex>:<key hex>".
// It's an internal detail, so the sign-in test in ch16 guards it.
function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize('NFKC'),
      salt,
      64,
      { N: 16384, r: 16, p: 1, maxmem: 64 * 1024 * 1024 },
      (error, key) => (error ? reject(error) : resolve(`${salt}:${key.toString('hex')}`)),
    );
  });
}

export default defineSeed<typeof import('./schema')>(async ({ db, schema }) => {
  const now = new Date();
  const people = [
    { id: crypto.randomUUID(), name: 'Ada', email: 'ada@example.com' },
    { id: crypto.randomUUID(), name: 'Grace', email: 'grace@example.com' },
  ];

  await db.insert(userTable).values(
    people.map((p) => ({ ...p, emailVerified: true, createdAt: now, updatedAt: now })),
  );
  await db.insert(accountTable).values(
    await Promise.all(
      people.map(async (p) => ({
        id: crypto.randomUUID(),
        accountId: p.id,
        providerId: 'credential',
        userId: p.id,
        password: await hashPassword(SEED_PASSWORD),
        createdAt: now,
        updatedAt: now,
      })),
    ),
  );

  const [ada, grace] = people;
  const [board] = await db
    .insert(schema.boards)
    .values({ name: 'Launch plan', ownerId: ada.id })
    .returning();

  await db.insert(schema.boardMembers).values([
    { boardId: board.id, userId: ada.id, role: 'owner' },
    { boardId: board.id, userId: grace.id, role: 'member' },
  ]);

  const cards = await db
    .insert(schema.cards)
    .values([
      { boardId: board.id, column: 'todo', position: 1000, title: 'Write the launch post', createdBy: ada.id },
      { boardId: board.id, column: 'todo', position: 2000, title: 'Record a demo video', createdBy: grace.id },
      { boardId: board.id, column: 'doing', position: 1000, title: 'Fix the sign-up email', createdBy: ada.id },
      { boardId: board.id, column: 'done', position: 1000, title: 'Pick a domain', createdBy: grace.id },
    ])
    .returning();

  await db.insert(schema.comments).values([
    { cardId: cards[0].id, authorId: grace.id, body: 'Lead with the live board demo, it sells itself.' },
    { cardId: cards[0].id, authorId: ada.id, body: 'Agreed. I will keep it under 800 words.' },
    { cardId: cards[0].id, authorId: grace.id, body: 'Add a short FAQ about pricing at the end.' },
  ]);
});
