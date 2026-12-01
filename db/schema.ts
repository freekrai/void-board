import { userTable } from '@auth-schema';
import { sql } from 'void/db';
import { index, integer, primaryKey, real, sqliteTable, text } from 'void/schema-d1';

const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const createdAt = () =>
  integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch('subsec') * 1000)`);

export const COLUMNS = ['todo', 'doing', 'done'] as const;
export type Column = (typeof COLUMNS)[number];

export const boards = sqliteTable('boards', {
  id: id(),
  name: text('name').notNull(),
  ownerId: text('owner_id')
    .notNull()
    .references(() => userTable.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
});

export const boardMembers = sqliteTable(
  'board_members',
  {
    boardId: text('board_id')
      .notNull()
      .references(() => boards.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['owner', 'member'] })
      .notNull()
      .default('member'),
  },
  (t) => [primaryKey({ columns: [t.boardId, t.userId] }), index('board_members_user_idx').on(t.userId)],
);

export const cards = sqliteTable(
  'cards',
  {
    id: id(),
    boardId: text('board_id')
      .notNull()
      .references(() => boards.id, { onDelete: 'cascade' }),
    column: text('column', { enum: COLUMNS }).notNull().default('todo'),
    // Fractional ordering: a card dropped between two others takes the midpoint.
    position: real('position').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    createdBy: text('created_by').references(() => userTable.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`)
      .$onUpdate(() => new Date()),
  },
  (t) => [index('cards_board_column_idx').on(t.boardId, t.column, t.position)],
);

export const comments = sqliteTable(
  'comments',
  {
    id: id(),
    cardId: text('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    authorId: text('author_id').references(() => userTable.id, { onDelete: 'set null' }),
    body: text('body').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('comments_card_idx').on(t.cardId)],
);

export const attachments = sqliteTable(
  'attachments',
  {
    id: id(),
    cardId: text('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    uploaderId: text('uploader_id').references(() => userTable.id, { onDelete: 'set null' }),
    storageKey: text('storage_key').notNull().unique(),
    filename: text('filename').notNull(),
    contentType: text('content_type').notNull(),
    size: integer('size').notNull(),
    // pending -> ready | failed, set by the queue consumer in ch19
    status: text('status', { enum: ['pending', 'ready', 'failed'] })
      .notNull()
      .default('pending'),
    preview: text('preview'),
    createdAt: createdAt(),
  },
  (t) => [index('attachments_card_idx').on(t.cardId)],
);

export type Board = typeof boards.$inferSelect;
export type Card = typeof cards.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type Attachment = typeof attachments.$inferSelect;
