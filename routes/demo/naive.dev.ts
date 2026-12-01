// Development-only: what goes wrong if you hand multi-line HTML straight to
// stream.send(). Only the first line carries the "elements" key.
import { defineHandler } from 'void';
import { eventStream } from 'void/sse';

export const GET = defineHandler(() =>
  eventStream(async (stream) => {
    await stream.send({
      event: 'datastar-patch-elements',
      data: 'elements <div id="greeting">\n<p>second line</p>\n</div>',
    });
  }),
);
