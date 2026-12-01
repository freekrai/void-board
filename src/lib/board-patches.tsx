import type { Column } from '@schema';
import { CardList, ColumnCount } from '../views/board';
import { listCards } from './boards';
import { patchElements } from './datastar';
import { render } from './render';

/** Fresh card lists + counts for the columns a change touched. */
export async function columnPatches(boardId: string, columns: readonly Column[]) {
  const events = [];
  for (const column of new Set(columns)) {
    const cards = await listCards(boardId, column);
    events.push(patchElements(await render(<CardList column={column} cards={cards} />)));
    events.push(patchElements(await render(<ColumnCount column={column} count={cards.length} />)));
  }
  return events;
}
