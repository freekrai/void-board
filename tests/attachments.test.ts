import { describe, expect, it, vi } from 'vitest';

// src/lib/attachments.ts imports void/db for its queries; these tests only use
// the pure helpers, so stub the module out.
vi.mock('void/db', () => ({ db: {}, and: vi.fn(), asc: vi.fn(), eq: vi.fn() }));

const { checkUpload, describe: describeFile, MAX_BYTES, sniffMatches } = await import('../src/lib/attachments');

const png = (w: number, h: number) => {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, w);
  view.setUint32(20, h);
  return bytes;
};

describe('checkUpload', () => {
  it('accepts an allowed type under the limit', () => {
    expect(checkUpload(new File(['hi'], 'a.txt', { type: 'text/plain' })).ok).toBe(true);
  });
  it('rejects missing, empty, oversized and disallowed files', () => {
    expect(checkUpload(undefined)).toEqual({ ok: false, error: 'Choose a file first.' });
    expect(checkUpload(new File([], 'a.txt', { type: 'text/plain' }))).toMatchObject({ ok: false });
    const big = new File([new Uint8Array(MAX_BYTES + 1)], 'big.txt', { type: 'text/plain' });
    expect(checkUpload(big)).toEqual({ ok: false, error: 'Files can be at most 5 MB.' });
    expect(checkUpload(new File(['<b>'], 'x.html', { type: 'text/html' }))).toEqual({
      ok: false,
      error: 'Files of type "text/html" aren\'t allowed.',
    });
  });
});

describe('describe', () => {
  it('reads PNG dimensions', () => {
    expect(describeFile(png(640, 480), 'image/png')).toBe('PNG image, 640×480');
  });
  it('previews text, collapsing whitespace', () => {
    expect(describeFile(new TextEncoder().encode('one\n\ntwo   three'), 'text/plain')).toBe('one two three');
  });
  it('counts PDF pages', () => {
    const pdf = new TextEncoder().encode('%PDF-1.4 /Type /Pages /Type /Page /Type /Page ');
    expect(describeFile(pdf, 'application/pdf')).toBe('PDF, 2 pages');
  });
});

describe('sniffMatches', () => {
  it('checks magic bytes for binary types', () => {
    expect(sniffMatches(png(1, 1), 'image/png')).toBe(true);
    expect(sniffMatches(new TextEncoder().encode('<script>'), 'image/png')).toBe(false);
    expect(sniffMatches(new TextEncoder().encode('%PDF-1.7'), 'application/pdf')).toBe(true);
  });
});
