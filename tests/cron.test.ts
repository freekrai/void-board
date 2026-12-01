import { boardMembers, comments } from '@schema';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmailTestHarness } from 'void/email/testing';
import { createTestDb } from './helpers/test-db';
import { ada, mallory, seed } from './helpers/fixtures';

const state = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import('./helpers/test-db').createTestDb> }));
vi.mock('void/db', async () => ({
  ...(await vi.importActual<object>('drizzle-orm')),
  db: new Proxy({}, { get: (_, key) => Reflect.get(state.db, key) }),
}));

const digest = (await import('../crons/nightly-digest')).default;
const { cron } = await import('../crons/nightly-digest');

let inbox: ReturnType<typeof createEmailTestHarness>;
beforeEach(async () => {
  state.db = createTestDb();
  await seed(state.db);
  inbox = createEmailTestHarness();
});
afterEach(() => inbox.dispose());

const run = () => digest({ cron, scheduledTime: Date.now(), noRetry() {} } as never, {} as never, {} as never);

describe('nightly digest cron', () => {
  it('runs at 07:00 UTC', () => {
    expect(cron).toBe('0 7 * * *');
  });

  it('emails each member of a board with activity, through sendEmail', async () => {
    await state.db.insert(boardMembers).values({ boardId: 'board-1', userId: mallory.id });
    await state.db.insert(comments).values({ cardId: 'card-1', authorId: ada.id, body: 'Looks good' });
    await run();

    expect(inbox.messages.flatMap((m) => [m.to].flat().map((to) => (typeof to === "string" ? to : to.email))).sort()).toEqual(['ada@example.com', 'mallory@example.com']);
    const message = inbox.messages[0];
    expect(message.subject).toMatch(/^Void Board digest for \d{4}-\d{2}-\d{2}$/);
    expect(message.text).toContain('Launch plan');
    expect(message.text).toContain('New comments: 1');
  });
});
