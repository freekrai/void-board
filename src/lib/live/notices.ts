import type { Column } from '@schema';

/** What a mutation tells live viewers: which columns of a board changed. */
export type BoardNotice = { columns: Column[]; at: number };
