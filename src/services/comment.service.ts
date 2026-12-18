import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { comments, posts } from "../db/schema.js";
import { ApiError } from "../lib/http.js";
import { cached, cacheTtl, invalidateComments } from "../lib/cache.js";

type CommentRow = {
  id: string;
  postId?: string;
  parentId: string | null;
  authorName: string;
  body: string;
  createdAt: Date;
  status: "pending" | "approved" | "rejected";
};

export type CommentNode = Omit<CommentRow, "postId"> & { replies: CommentNode[] };

function buildTree(rows: CommentRow[]): CommentNode[] {
  const byId = new Map<string, CommentNode>();
  for (const row of rows) {
    byId.set(row.id, { ...row, replies: [] });
  }
  const roots: CommentNode[] = [];
  for (const row of rows) {
    const node = byId.get(row.id)!;
    if (row.parentId && byId.has(row.parentId)) {
      byId.get(row.parentId)!.replies.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

async function getPublishedPostBySlug(postSlug: string) {
  const [post] = await db()
    .select({ id: posts.id, commentMode: posts.commentMode, status: posts.status })
    .from(posts)
    .where(eq(posts.slug, postSlug))
    .limit(1);
  if (!post || post.status !== "published") throw new ApiError(404, "Post not found");
  return post;
}

export async function listApprovedComments(postSlug: string) {
  return cached(`comments:approved:${postSlug}`, cacheTtl.fullPost, async () => {
    const post = await getPublishedPostBySlug(postSlug);
    const items = await db()
      .select({
        id: comments.id,
        parentId: comments.parentId,
        authorName: comments.authorName,
        body: comments.body,
        createdAt: comments.createdAt,
        status: comments.status,
      })
      .from(comments)
      .where(and(eq(comments.postId, post.id), eq(comments.status, "approved")))
      .orderBy(asc(comments.createdAt));
    return buildTree(items as CommentRow[]);
  });
}

export async function createComment(input: {
  postSlug: string;
  authorName?: string;
  body: string;
  deviceId?: string;
  parentId?: string;
}) {
  const post = await getPublishedPostBySlug(input.postSlug);
  if (post.commentMode !== "open") {
    throw new ApiError(403, "Comments are not open for this post");
  }

  const body = input.body.trim();
  if (body.length < 2) throw new ApiError(400, "Comment is too short");
  if (body.length > 2000) throw new ApiError(400, "Comment is too long");

  let parentId: string | null = null;
  if (input.parentId) {
    const [parent] = await db()
      .select({ id: comments.id, postId: comments.postId, status: comments.status })
      .from(comments)
      .where(eq(comments.id, input.parentId))
      .limit(1);
    if (!parent || parent.postId !== post.id) throw new ApiError(400, "Parent comment not found");
    if (parent.status !== "approved") throw new ApiError(400, "You can only reply to an approved comment");
    parentId = parent.id;
  }

  const authorName = (input.authorName || "").trim().slice(0, 80) || "Reader";

  const [created] = await db()
    .insert(comments)
    .values({
      postId: post.id,
      parentId,
      authorName,
      body,
      deviceId: input.deviceId?.slice(0, 120) || null,
      // Default pending for moderation (admin can approve).
      status: "pending",
    })
    .returning();

  invalidateComments(input.postSlug);
  return created;
}

export async function moderateComment(id: string, status: "approved" | "rejected") {
  const [updated] = await db()
    .update(comments)
    .set({ status })
    .where(eq(comments.id, id))
    .returning();
  if (!updated) throw new ApiError(404, "Comment not found");
  invalidateComments();
  return updated;
}

export async function listPendingComments(limit = 50) {
  return db()
    .select({
      id: comments.id,
      postId: comments.postId,
      parentId: comments.parentId,
      authorName: comments.authorName,
      body: comments.body,
      status: comments.status,
      createdAt: comments.createdAt,
    })
    .from(comments)
    .where(eq(comments.status, "pending"))
    .orderBy(desc(comments.createdAt))
    .limit(Math.min(Math.max(limit, 1), 200));
}

export async function deleteComment(id: string) {
  const [deleted] = await db().delete(comments).where(eq(comments.id, id)).returning({ id: comments.id });
  if (!deleted) throw new ApiError(404, "Comment not found");
  invalidateComments();
  return deleted;
}
