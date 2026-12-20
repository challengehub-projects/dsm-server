import { relations } from "drizzle-orm";
import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  index,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

export const categoryEnum = pgEnum("post_category", [
  "entertainment",
  "futo-gist",
  "news",
  "sports",
  "academics",
  "finance",
]);

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: varchar("slug", { length: 60 }).notNull().unique(),
    label: varchar("label", { length: 80 }).notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("categories_sort_idx").on(t.sortOrder)],
);

export const postStatusEnum = pgEnum("post_status", ["draft", "published"]);

export const commentModeEnum = pgEnum("comment_mode", ["open", "locked", "off"]);

export const commentStatusEnum = pgEnum("comment_status", [
  "pending",
  "approved",
  "rejected",
]);

export const pushPlatformEnum = pgEnum("push_platform", ["web", "android", "ios"]);

export const posts = pgTable(
  "posts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: varchar("slug", { length: 220 }).notNull().unique(),
    title: varchar("title", { length: 220 }).notNull(),
    excerpt: text("excerpt").notNull(),
    body: jsonb("body").$type<string[]>().notNull().default([]),
    category: categoryEnum("category").notNull(),
    status: postStatusEnum("status").notNull().default("draft"),
    commentMode: commentModeEnum("comment_mode").notNull().default("open"),
    pinnedHero: boolean("pinned_hero").notNull().default(false),
    coverImage: text("cover_image").notNull(),
    gallery: jsonb("gallery")
      .$type<{ url: string; alt: string }[]>()
      .notNull()
      .default([]),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    readTimeMin: integer("read_time_min").notNull().default(2),
    author: varchar("author", { length: 120 }).notNull().default("MSROC Team"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    views: integer("views").notNull().default(0),
    likes: integer("likes").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("posts_status_published_at_idx").on(t.status, t.publishedAt),
    index("posts_category_idx").on(t.category),
  ],
);

export const comments = pgTable(
  "comments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id").references((): AnyPgColumn => comments.id, { onDelete: "cascade" }),
    authorName: varchar("author_name", { length: 80 }).notNull().default("Reader"),
    body: text("body").notNull(),
    status: commentStatusEnum("status").notNull().default("pending"),
    deviceId: varchar("device_id", { length: 120 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("comments_post_status_idx").on(t.postId, t.status),
    index("comments_parent_idx").on(t.parentId),
  ],
);

/**
 * One like per browser per post. The unique index makes double-likes impossible
 * even if two requests arrive at the same time.
 */
export const postLikes = pgTable(
  "post_likes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    deviceId: varchar("device_id", { length: 120 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("post_likes_post_device_uidx").on(t.postId, t.deviceId)],
);

/** One counted view per browser per post, so refreshes cannot inflate views. */
export const postViews = pgTable(
  "post_views",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    deviceId: varchar("device_id", { length: 120 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("post_views_post_device_uidx").on(t.postId, t.deviceId)],
);

export const subscribers = pgTable("subscribers", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  status: varchar("status", { length: 20 }).notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const pushTokens = pgTable(
  "push_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    token: text("token").notNull(),
    platform: pushPlatformEnum("platform").notNull().default("web"),
    deviceId: varchar("device_id", { length: 120 }),
    userAgent: text("user_agent"),
    isActive: boolean("is_active").notNull().default(true),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("push_tokens_token_uidx").on(t.token),
    index("push_tokens_active_idx").on(t.isActive),
  ],
);

export const notificationLogs = pgTable("notification_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: varchar("title", { length: 200 }).notNull(),
  body: text("body").notNull(),
  target: varchar("target", { length: 50 }).notNull().default("all"), // all | topic | token
  topic: varchar("topic", { length: 120 }),
  postId: uuid("post_id").references(() => posts.id, { onDelete: "set null" }),
  status: varchar("status", { length: 30 }).notNull().default("sent"), // sent | failed | partial
  successCount: integer("success_count").notNull().default(0),
  failureCount: integer("failure_count").notNull().default(0),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const postsRelations = relations(posts, ({ many }) => ({
  comments: many(comments),
}));

export const commentsRelations = relations(comments, ({ one, many }) => ({
  post: one(posts, { fields: [comments.postId], references: [posts.id] }),
  parent: one(comments, {
    fields: [comments.parentId],
    references: [comments.id],
    relationName: "comment_replies",
  }),
  replies: many(comments, { relationName: "comment_replies" }),
}));

export type Post = typeof posts.$inferSelect;
export type NewPost = typeof posts.$inferInsert;
export type Comment = typeof comments.$inferSelect;
export type NewComment = typeof comments.$inferInsert;
export type Subscriber = typeof subscribers.$inferSelect;
export type PushToken = typeof pushTokens.$inferSelect;
export type CategoryRow = typeof categories.$inferSelect;
export type NewCategoryRow = typeof categories.$inferInsert;
