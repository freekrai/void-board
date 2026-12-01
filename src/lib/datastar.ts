// Datastar SSE helpers for Void.
//
// Datastar reads each `data:` line as "<key> <value>" and joins repeated keys
// with "\n". void/sse's formatSseText() splits `data` on newlines and writes
// one `data:` line per line, so multi-line HTML must have the key on EVERY
// line ("elements <li>", "elements </li>"), or Datastar sees garbage keys.
// These helpers build that data block; the result plugs into stream.send().
import { formatSseText, type SseTextMessage } from 'void/sse';

export type PatchMode =
  | 'outer'
  | 'inner'
  | 'replace'
  | 'prepend'
  | 'append'
  | 'before'
  | 'after'
  | 'remove';

type EventOptions = { id?: string; retry?: number };

export type PatchElementsOptions = EventOptions & {
  selector?: string;
  mode?: PatchMode;
  useViewTransition?: boolean;
};

export type PatchSignalsOptions = EventOptions & { onlyIfMissing?: boolean };

const NEWLINE = /\r\n|\r|\n/;

function prefixLines(key: string, value: string): string[] {
  return value.split(NEWLINE).map((line) => `${key} ${line}`);
}

function message(event: string, lines: string[], opts: EventOptions): SseTextMessage {
  return { event, id: opts.id, retry: opts.retry, data: lines.join('\n') };
}

export function patchElements(html: string, opts: PatchElementsOptions = {}): SseTextMessage {
  const lines: string[] = [];
  if (opts.selector) lines.push(`selector ${opts.selector}`);
  if (opts.mode && opts.mode !== 'outer') lines.push(`mode ${opts.mode}`);
  if (opts.useViewTransition) lines.push('useViewTransition true');
  if (html !== '') lines.push(...prefixLines('elements', html));
  return message('datastar-patch-elements', lines, opts);
}

export function removeElements(selector: string, opts: EventOptions = {}): SseTextMessage {
  return patchElements('', { ...opts, selector, mode: 'remove' });
}

export function patchSignals(
  signals: Record<string, unknown>,
  opts: PatchSignalsOptions = {},
): SseTextMessage {
  const lines: string[] = [];
  if (opts.onlyIfMissing) lines.push('onlyIfMissing true');
  lines.push(...prefixLines('signals', JSON.stringify(signals)));
  return message('datastar-patch-signals', lines, opts);
}

/** Serialize events into one SSE body, for handlers that answer in one go. */
export function formatEvents(events: SseTextMessage[]): string {
  return events.map((event) => formatSseText(event)).join('');
}

/** A complete text/event-stream Response for a short-lived @get/@post. */
export function datastarResponse(...events: SseTextMessage[]): Response {
  return new Response(formatEvents(events), {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
    },
  });
}

/**
 * Read the signals Datastar sent: `?datastar=<json>` on GET/DELETE,
 * a JSON body on POST/PUT/PATCH. Returns {} when there are none.
 */
export async function readSignals<T extends Record<string, unknown>>(
  request: Request,
): Promise<Partial<T>> {
  try {
    if (request.method === 'GET' || request.method === 'DELETE') {
      const raw = new URL(request.url).searchParams.get('datastar');
      return raw ? (JSON.parse(raw) as Partial<T>) : {};
    }
    const type = request.headers.get('content-type') ?? '';
    if (!type.includes('application/json')) return {};
    return (await request.json()) as Partial<T>;
  } catch {
    return {};
  }
}

/**
 * Datastar has no redirect event, so send a script that navigates and then
 * removes itself (the same trick as the official SDK's executeScript).
 */
export function redirect(url: string, opts: EventOptions = {}): SseTextMessage {
  // JSON.stringify quotes the URL; escaping "<" keeps "</script>" out of it.
  const target = JSON.stringify(url).replace(/</g, '\\u003c');
  return patchElements(
    `<script data-effect="el.remove()">window.location.href = ${target}</script>`,
    { ...opts, selector: 'body', mode: 'append' },
  );
}

export function isDatastarRequest(request: Request): boolean {
  return request.headers.get('datastar-request') === 'true';
}
