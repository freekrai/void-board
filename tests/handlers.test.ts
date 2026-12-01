import { attachments, cards } from '@schema';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb } from './helpers/test-db';
import { ada, asUser, mallory, seed } from './helpers/fixtures';
import { datastarHeaders, form, testApp } from './helpers/app';

// --- Void bindings, replaced per the Void testing guide (vi.mock) ----------
const state = vi.hoisted(() => ({
  db: null as unknown as ReturnType<typeof import('./helpers/test-db').createTestDb>,
  objects: new Map<string, { bytes: Uint8Array; contentType?: string }>(),
  sent: [] as unknown[],
}));

// void/db: Drizzle's operators plus a `db` that points at this test's SQLite.
vi.mock('void/db', async () => ({
  ...(await vi.importActual<object>('drizzle-orm')),
  db: new Proxy({}, { get: (_, key) => Reflect.get(state.db, key) }),
}));

// void/storage: an in-memory bucket with the bits of R2Bucket the app uses.
vi.mock('void/storage', () => ({
  storage: {
    put: async (key: string, value: ArrayBuffer, options?: { httpMetadata?: { contentType?: string } }) => {
      state.objects.set(key, { bytes: new Uint8Array(value), contentType: options?.httpMetadata?.contentType });
    },
    get: async (key: string) => {
      const object = state.objects.get(key);
      return object ? { arrayBuffer: async () => object.bytes.buffer } : null;
    },
    delete: async (keys: string | string[]) => [keys].flat().forEach((key) => state.objects.delete(key)),
  },
}));

// void/queues: record what would have been sent.
vi.mock('void/queues', () => ({
  queues: { attachments: { send: async (body: unknown) => void state.sent.push(body) } },
}));

// The live feed is a Durable Object, which doesn't exist in Node.
const notifyBoard = vi.fn(async () => {});
vi.mock('../src/lib/live/notify', () => ({ notifyBoard }));

// Route modules import the mocks above, so load them afterwards.
const createCard = await import('../routes/boards/[boardId]/cards/index');
const moveCard = await import('../routes/boards/[boardId]/cards/[cardId]/move');
const upload = await import('../routes/boards/[boardId]/cards/[cardId]/attachments');
const signIn = await import('../routes/auth/sign-in');
const attachmentQueue = (await import('../queues/attachments')).default;

beforeEach(async () => {
  state.db = createTestDb();
  state.objects.clear();
  state.sent.length = 0;
  notifyBoard.mockClear();
  await seed(state.db);
});

const cardsApp = (user: unknown) =>
  testApp(
    [
      ['POST', '/boards/:boardId/cards', createCard.POST],
      ['POST', '/boards/:boardId/cards/:cardId/move', moveCard.POST],
      ['POST', '/boards/:boardId/cards/:cardId/attachments', upload.POST],
    ],
    { user },
  );

describe('POST /boards/:boardId/cards', () => {
  it('creates a card, patches the column and notifies live viewers', async () => {
    const res = await cardsApp(asUser(ada)).request('/boards/board-1/cards', {
      method: 'POST',
      headers: datastarHeaders,
      body: form({ column: 'todo', title: '<b>Ship it</b>' }),
    });
    const body = await res.text();
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(body).toContain('data: elements <div id="cards-todo" class="cards">');
    expect(body).toContain('&lt;b&gt;Ship it&lt;/b&gt;'); // escaped
    expect(body).toContain('data: elements <span id="count-todo" class="muted">2</span>');
    expect(body).toContain('data: mode replace'); // fresh form for the author
    expect(notifyBoard).toHaveBeenCalledWith('board-1', ['todo']);
    const rows = await state.db.select().from(cards).where(eq(cards.boardId, 'board-1'));
    expect(rows.map((r) => [r.title, r.position])).toEqual([
      ['First card', 1000],
      ['<b>Ship it</b>', 2000],
    ]);
  });

  it('patches a validation error and writes nothing', async () => {
    const res = await cardsApp(asUser(ada)).request('/boards/board-1/cards', {
      method: 'POST',
      body: form({ column: 'todo', title: '   ' }),
    });
    expect(await res.text()).toContain('<p class="error">A card needs a title.</p>');
    expect(notifyBoard).not.toHaveBeenCalled();
    expect(await state.db.select().from(cards)).toHaveLength(1);
  });

  it('hides boards from non-members', async () => {
    const res = await cardsApp(asUser(mallory)).request('/boards/board-1/cards', {
      method: 'POST',
      body: form({ column: 'todo', title: 'sneaky' }),
    });
    expect(res.status).toBe(404);
    expect(await state.db.select().from(cards)).toHaveLength(1);
  });

  it('redirects signed-out POSTs with 303', async () => {
    const res = await cardsApp(null).request('/boards/board-1/cards', {
      method: 'POST',
      body: form({ column: 'todo', title: 'x' }),
    });
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/sign-in');
  });
});

describe('POST /boards/:boardId/cards/:cardId/move', () => {
  it('moves a card and patches both columns', async () => {
    const res = await cardsApp(asUser(ada)).request('/boards/board-1/cards/card-1/move?to=doing', { method: 'POST' });
    const body = await res.text();
    expect(body).toContain('id="cards-todo"');
    expect(body).toContain('id="cards-doing"');
    const [card] = await state.db.select().from(cards).where(eq(cards.id, 'card-1'));
    expect(card.column).toBe('doing');
    expect(notifyBoard).toHaveBeenCalledWith('board-1', ['todo', 'doing']);
  });

  it('rejects a bad query with withValidator 400 JSON', async () => {
    const res = await cardsApp(asUser(ada)).request('/boards/board-1/cards/card-1/move?to=nowhere', { method: 'POST' });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'Validation failed' });
  });
});

describe('attachments', () => {
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 4, 0, 0, 0, 3]);

  it('stores an upload in R2, records it as pending and queues a job', async () => {
    const res = await cardsApp(asUser(ada)).request('/boards/board-1/cards/card-1/attachments', {
      method: 'POST',
      body: form({ file: new File([pngBytes], 'tiny.png', { type: 'image/png' }) }),
    });
    expect(await res.text()).toContain('tiny.png');
    const [row] = await state.db.select().from(attachments);
    expect(row).toMatchObject({ filename: 'tiny.png', status: 'pending', size: pngBytes.length });
    expect(row.storageKey).toMatch(/^attachments\/board-1\/card-1\/[0-9a-f-]{36}$/);
    expect(state.objects.get(row.storageKey)?.contentType).toBe('image/png');
    expect(state.sent).toEqual([{ attachmentId: row.id }]);
  });

  it('refuses disallowed types before touching storage', async () => {
    const res = await cardsApp(asUser(ada)).request('/boards/board-1/cards/card-1/attachments', {
      method: 'POST',
      body: form({ file: new File(['<script>'], 'x.html', { type: 'text/html' }) }),
    });
    expect(await res.text()).toContain('Files of type &quot;text/html&quot; aren&#39;t allowed.');
    expect(state.objects.size).toBe(0);
    expect(state.sent).toHaveLength(0);
  });

  it('the queue consumer marks good files ready and spoofed ones failed', async () => {
    await state.db.insert(attachments).values([
      { id: 'a-good', cardId: 'card-1', storageKey: 'k/good', filename: 'g.png', contentType: 'image/png', size: 24 },
      { id: 'a-fake', cardId: 'card-1', storageKey: 'k/fake', filename: 'f.png', contentType: 'image/png', size: 8 },
    ]);
    state.objects.set('k/good', { bytes: pngBytes });
    state.objects.set('k/fake', { bytes: new TextEncoder().encode('<script>') });

    const decisions: Record<string, string> = {};
    const message = (id: string) => ({
      id,
      body: { attachmentId: id },
      attempts: 1,
      timestamp: new Date(),
      ack: () => void (decisions[id] ??= 'ack'),
      retry: () => void (decisions[id] ??= 'retry'),
    });
    await attachmentQueue({ messages: [message('a-good'), message('a-fake')] } as never, {} as never);

    const rows = await state.db.select().from(attachments);
    expect(Object.fromEntries(rows.map((r) => [r.id, [r.status, r.preview]]))).toEqual({
      'a-good': ['ready', 'PNG image, 4×3'],
      'a-fake': ['failed', "Contents don't match the file type."],
    });
    expect(decisions).toEqual({ 'a-good': 'ack', 'a-fake': 'ack' });
  });
});

describe('POST /auth/sign-in', () => {
  const app = (signInEmail: (...args: unknown[]) => Promise<unknown>) =>
    testApp([['POST', '/auth/sign-in', signIn.POST]], { auth: { api: { signInEmail } } });

  it('signs in with a normalised email and redirects with a script patch', async () => {
    const signInEmail = vi.fn(async () => ({}));
    const res = await app(signInEmail).request('/auth/sign-in', {
      method: 'POST',
      body: form({ email: '  ADA@Example.com ', password: 'correct-horse-battery' }),
    });
    expect(await res.text()).toContain('window.location.href = "/boards"');
    expect(signInEmail).toHaveBeenCalledWith(
      expect.objectContaining({ body: { email: 'ada@example.com', password: 'correct-horse-battery' } }),
    );
  });

  it('turns a Better Auth error into a form error', async () => {
    const error = Object.assign(new Error('Invalid email or password'), {
      status: 'UNAUTHORIZED',
      body: { code: 'INVALID_EMAIL_OR_PASSWORD' },
    });
    const res = await app(async () => Promise.reject(error)).request('/auth/sign-in', {
      method: 'POST',
      body: form({ email: 'ada@example.com', password: 'nope-nope' }),
    });
    expect(await res.text()).toContain('<p id="error-form" class="error">Wrong email or password.</p>');
  });
});
