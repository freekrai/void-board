import { describe, expect, it, vi } from 'vitest';

vi.mock('void/db', () => ({ db: {}, count: vi.fn(), eq: vi.fn(), gte: vi.fn() }));

const { buildDigest } = await import('../src/lib/digest');

const ada = { name: 'Ada', email: 'ada@example.com' };
const day = new Date('2026-12-01T07:00:00Z');

describe('buildDigest', () => {
  it('returns null when nothing happened', () => {
    expect(buildDigest(ada, [{ board: 'Quiet', cardsChanged: [], comments: 0, attachments: 0 }], day)).toBeNull();
  });

  it('lists only active boards', () => {
    const digest = buildDigest(
      ada,
      [
        { board: 'Launch plan', cardsChanged: ['Write the post'], comments: 2, attachments: 1 },
        { board: 'Quiet', cardsChanged: [], comments: 0, attachments: 0 },
      ],
      day,
    );
    expect(digest?.subject).toBe('Void Board digest for 2026-12-01');
    expect(digest?.to).toBe('ada@example.com');
    expect(digest?.text).toContain('Launch plan\n  Cards changed (1): Write the post\n  New comments: 2\n  New attachments: 1');
    expect(digest?.text).not.toContain('Quiet');
  });
});
