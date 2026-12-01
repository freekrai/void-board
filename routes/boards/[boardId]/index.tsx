import { defineHandler } from 'void';
import { listCards, listMembers } from '../../../src/lib/boards';
import { requireBoard } from '../../../src/lib/guard';
import { BoardColumns } from '../../../src/views/board';
import { Layout } from '../../../src/views/layout';

export const GET = defineHandler(async (c) => {
  const { user, board } = await requireBoard(c);
  const [cards, members] = await Promise.all([listCards(board.id), listMembers(board.id)]);
  return c.html(
    <Layout title={board.name} user={user}>
      <h1>{board.name}</h1>
      <p class="muted">Members: {members.map((m) => m.name).join(', ')}</p>
      {/* Live updates: one long-lived @get; Datastar reconnects with Last-Event-ID. */}
      <div data-init={`@get('/boards/${board.id}/live?via=${c.req.query('live') === 'a' ? 'a' : 'b'}', {retry: 'always', retryMaxCount: 1000})`}></div>
      <BoardColumns boardId={board.id} cards={cards} />
      <div id="card-panel"></div>
      <form id="add-member" class="stack" data-on:submit={`@post('/boards/${board.id}/members', {contentType: 'form'})`}>
        <label for="member-email">Add a member by email</label>
        <input id="member-email" name="email" type="email" />
        <p id="error-member" class="error"></p>
      </form>
    </Layout>,
  );
});
