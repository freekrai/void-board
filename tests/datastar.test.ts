import { describe, expect, it } from 'vitest';
import { formatSseText } from 'void/sse';
import {
  datastarResponse,
  formatEvents,
  patchElements,
  patchSignals,
  readSignals,
  redirect,
  removeElements,
} from '../src/lib/datastar';

// The same parsing Datastar 1.0.5 does on the client: join data lines with
// "\n", then split each line at the first space into key and value.
function parseFrame(frame: string) {
  let event = '';
  const data: string[] = [];
  for (const line of frame.trimEnd().split('\n')) {
    if (line.startsWith('event: ')) event = line.slice(7);
    if (line.startsWith('data: ')) data.push(line.slice(6));
  }
  const fields: Record<string, string[]> = {};
  for (const line of data) {
    const space = line.indexOf(' ');
    (fields[line.slice(0, space)] ||= []).push(line.slice(space + 1));
  }
  return { event, fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.join('\n')])) };
}

describe('patchElements', () => {
  it('prefixes every line of multi-line HTML with "elements "', () => {
    const html = '<ul id="list">\n  <li>one</li>\n  <li>two</li>\n</ul>';
    const frame = formatSseText(patchElements(html));

    expect(frame).toBe(
      'event: datastar-patch-elements\n' +
        'data: elements <ul id="list">\n' +
        'data: elements   <li>one</li>\n' +
        'data: elements   <li>two</li>\n' +
        'data: elements </ul>\n\n',
    );
    expect(parseFrame(frame).fields.elements).toBe(html);
  });

  it('shows why the prefix matters: an unprefixed frame loses lines', () => {
    const html = '<ul id="list">\n<li>one</li>\n</ul>';
    const naive = formatSseText({ event: 'datastar-patch-elements', data: `elements ${html}` });
    expect(parseFrame(naive).fields.elements).toBe('<ul id="list">');
  });

  it('handles CRLF line endings', () => {
    const frame = formatSseText(patchElements('<p id="a">\r\nhi\r\n</p>'));
    expect(parseFrame(frame).fields.elements).toBe('<p id="a">\nhi\n</p>');
  });

  it('writes selector, mode, view transition, id and retry', () => {
    const frame = formatSseText(
      patchElements('<li>x</li>', {
        selector: '#list',
        mode: 'append',
        useViewTransition: true,
        id: 'evt-7',
        retry: 2000,
      }),
    );
    expect(frame).toBe(
      'id: evt-7\nevent: datastar-patch-elements\nretry: 2000\n' +
        'data: selector #list\ndata: mode append\ndata: useViewTransition true\n' +
        'data: elements <li>x</li>\n\n',
    );
  });

  it('omits the default outer mode', () => {
    expect(patchElements('<p id="a"></p>', { mode: 'outer' }).data).toBe('elements <p id="a"></p>');
  });

  it('removeElements sends selector + remove mode and no elements line', () => {
    expect(removeElements('#card-1').data).toBe('selector #card-1\nmode remove');
  });
});

describe('patchSignals', () => {
  it('serializes signals as one JSON line', () => {
    const frame = formatSseText(patchSignals({ count: 2, note: 'a\nb' }));
    expect(frame).toBe(
      'event: datastar-patch-signals\ndata: signals {"count":2,"note":"a\\nb"}\n\n',
    );
  });

  it('supports onlyIfMissing', () => {
    expect(patchSignals({ a: 1 }, { onlyIfMissing: true }).data).toBe(
      'onlyIfMissing true\nsignals {"a":1}',
    );
  });
});

describe('responses', () => {
  it('formatEvents concatenates frames', () => {
    const body = formatEvents([patchSignals({ a: 1 }), removeElements('#x')]);
    expect(body.split('\n\n').filter(Boolean)).toHaveLength(2);
  });

  it('datastarResponse sets SSE headers', async () => {
    const res = datastarResponse(patchSignals({ ok: true }));
    expect(res.headers.get('content-type')).toBe('text/event-stream; charset=utf-8');
    expect(await res.text()).toContain('data: signals {"ok":true}');
  });
});

describe('readSignals', () => {
  it('reads ?datastar= on GET', async () => {
    const url = `https://example.com/x?datastar=${encodeURIComponent('{"name":"Ada"}')}`;
    expect(await readSignals(new Request(url))).toEqual({ name: 'Ada' });
  });

  it('reads a JSON body on POST', async () => {
    const req = new Request('https://example.com/x', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"count":3}',
    });
    expect(await readSignals(req)).toEqual({ count: 3 });
  });

  it('returns {} for bad JSON or no signals', async () => {
    expect(await readSignals(new Request('https://example.com/x?datastar=%7B'))).toEqual({});
    expect(await readSignals(new Request('https://example.com/x'))).toEqual({});
  });
});

describe('redirect', () => {
  it('appends a self-removing navigation script to <body>', () => {
    expect(redirect('/boards').data).toBe(
      'selector body\nmode append\n' +
        'elements <script data-effect="el.remove()">window.location.href = "/boards"</script>',
    );
  });

  it('cannot be used to close the script tag', () => {
    expect(redirect('/x</script><b>').data).toContain('"/x\\u003c/script>\\u003cb>"');
  });
});
