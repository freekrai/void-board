import { defineHandler } from 'void';
import { Layout } from '../../src/views/layout';

export const GET = defineHandler((c) =>
  c.html(
    <Layout title="Datastar demo">
      <h1>Datastar on Void</h1>
      <div data-signals="{name: '', greetings: 0, ticks: 0}">
        <section class="panel">
          <h2>1. Signals and a POST</h2>
          <label for="name">Your name</label>
          <input id="name" data-bind="name" placeholder="Ada" />
          <p>
            <button class="primary" data-on:click="@post('/demo/greet')">
              Greet me
            </button>{' '}
            <span class="muted">
              greetings sent: <strong data-text="$greetings"></strong>
            </span>
          </p>
          <div id="greeting"></div>
        </section>

        <section class="panel">
          <h2>2. A streamed GET</h2>
          <button data-on:click="@get('/demo/stream')">Stream five ticks</button>{' '}
          <span class="muted">
            ticks: <strong data-text="$ticks"></strong>
          </span>
          <ul id="ticks" class="list"></ul>
        </section>
      </div>
    </Layout>,
  ),
);
