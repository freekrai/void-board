import { patchElements } from './datastar';
import type { FieldErrors } from './validate';

/** One patch per field: messages for the failing fields, blanks for the rest. */
export function errorPatches(fields: string[], errors: FieldErrors) {
  return [...fields, 'form'].map((name) =>
    patchElements(`<p id="error-${name}" class="error">${escapeHtml(errors[name] ?? '')}</p>`),
  );
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Better Auth's APIError, duck-typed so we don't import better-auth directly. */
export function authErrorCode(error: unknown): string | null {
  if (!(error instanceof Error) || !('body' in error)) return null;
  const body = (error as { body?: { code?: unknown } }).body;
  return typeof body?.code === 'string' ? body.code : 'UNKNOWN';
}
