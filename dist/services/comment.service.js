import { asc, desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { comments, posts } from "../db/schema.js";
import { ApiError } from "../lib/http.js";
import { cached, cacheTtl, invalidateComments } from "../lib/cache.js";
import { broadcast } from "../realtime.js";
const STICKER_TOKEN = /\[\[sticker:[a-z0-9-]+\]\]/;
function generateGuestName() {
    return `Guest_${Math.floor(1000 + Math.random() * 9000)}`;
}
function buildTree(rows) {
    const byId = new Map();
    for (const row of rows) {
        byId.set(row.id, { ...row, replies: [] });
    }
    const roots = [];
    for (const row of rows) {
        const node = byId.get(row.id);
        if (row.parentId && byId.has(row.parentId)) {
            byId.get(row.parentId).replies.push(node);
        }
        else {
            roots.push(node);
        }
    }
    return roots;
}
function publicTree(nodes, viewerDeviceId) {
    return nodes.map(({ deviceId, replies, ...rest }) => ({
        ...rest,
        mine: !!viewerDeviceId && deviceId === viewerDeviceId,
        replies: publicTree(replies, viewerDeviceId),
    }));
}
async function getPublishedPostBySlug(postSlug) {
    const [post] = await db()
        .select({ id: posts.id, commentMode: posts.commentMode, status: posts.status })
        .from(posts)
        .where(eq(posts.slug, postSlug))
        .limit(1);
    if (!post || post.status !== "published")
        throw new ApiError(404, "Post not found");
    return post;
}
export async function listApprovedComments(postSlug, viewerDeviceId, includeMine = false) {
    const all = await cached(`comments:all:${postSlug}`, cacheTtl.fullPost, async () => {
        const post = await getPublishedPostBySlug(postSlug);
        return db()
            .select({
            id: comments.id,
            parentId: comments.parentId,
            authorName: comments.authorName,
            body: comments.body,
            deviceId: comments.deviceId,
            createdAt: comments.createdAt,
            status: comments.status,
        })
            .from(comments)
            .where(eq(comments.postId, post.id))
            .orderBy(asc(comments.createdAt));
    });
    const visible = all.filter((row) => row.status === "approved" || (includeMine && !!viewerDeviceId && row.deviceId === viewerDeviceId));
    return publicTree(buildTree(visible), viewerDeviceId);
}
export async function createComment(input) {
    const body = input.body.trim();
    if (body.length < 2)
        throw new ApiError(400, "Comment is too short");
    if (body.length > 2000)
        throw new ApiError(400, "Comment is too long");
    const authorName = (input.authorName || "").trim().slice(0, 80) || generateGuestName();
    // Validate the post/parent and insert in one transaction so a deleted or
    // locked post cannot accept a comment halfway through the request.
    const created = await db().transaction(async (tx) => {
        const [post] = await tx
            .select({ id: posts.id, status: posts.status, commentMode: posts.commentMode })
            .from(posts)
            .where(eq(posts.slug, input.postSlug))
            .limit(1);
        if (!post || post.status !== "published")
            throw new ApiError(404, "Post not found");
        if (post.commentMode !== "open")
            throw new ApiError(403, "Comments are not open for this post");
        let parentId = null;
        if (input.parentId) {
            const [parent] = await tx
                .select({ id: comments.id, postId: comments.postId, status: comments.status })
                .from(comments)
                .where(eq(comments.id, input.parentId))
                .limit(1);
            if (!parent || parent.postId !== post.id)
                throw new ApiError(400, "Parent comment not found");
            if (parent.status !== "approved")
                throw new ApiError(400, "You can only reply to an approved comment");
            parentId = parent.id;
        }
        const [row] = await tx
            .insert(comments)
            .values({
            postId: post.id,
            parentId,
            authorName,
            body,
            deviceId: input.deviceId?.slice(0, 120) || null,
            // Open comments: visible to everyone immediately. Admin can still delete spam.
            status: "approved",
        })
            .returning();
        return row;
    });
    invalidateComments(input.postSlug);
    broadcast({ type: "comments", slug: input.postSlug, action: "created", id: created.id });
    return created;
}
export async function moderateComment(id, status) {
    const [updated] = await db()
        .update(comments)
        .set({ status })
        .where(eq(comments.id, id))
        .returning();
    if (!updated)
        throw new ApiError(404, "Comment not found");
    invalidateComments();
    broadcast({ type: "content" });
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
export async function deleteComment(id) {
    const [deleted] = await db().delete(comments).where(eq(comments.id, id)).returning({ id: comments.id });
    if (!deleted)
        throw new ApiError(404, "Comment not found");
    invalidateComments();
    broadcast({ type: "content" });
    return deleted;
}
export async function updateOwnComment(id, deviceId, input) {
    if (!deviceId || deviceId.length > 120) {
        throw new ApiError(403, "This browser cannot edit comments");
    }
    const body = input.body.trim();
    if (body.length < 2)
        throw new ApiError(400, "Comment is too short");
    if (body.length > 2000)
        throw new ApiError(400, "Comment is too long");
    if (STICKER_TOKEN.test(body))
        throw new ApiError(400, "Sticker comments cannot be edited");
    const nextAuthorName = input.authorName?.trim().slice(0, 80);
    const result = await db().transaction(async (tx) => {
        const [owned] = await tx
            .select({ id: comments.id, deviceId: comments.deviceId, postId: comments.postId, body: comments.body })
            .from(comments)
            .where(eq(comments.id, id))
            .limit(1);
        if (!owned)
            throw new ApiError(404, "Comment not found");
        if (owned.deviceId !== deviceId) {
            throw new ApiError(403, "You can only change your own comment");
        }
        if (STICKER_TOKEN.test(owned.body)) {
            throw new ApiError(400, "Sticker comments cannot be edited");
        }
        const [updated] = await tx
            .update(comments)
            .set({
            body,
            ...(nextAuthorName ? { authorName: nextAuthorName } : {}),
            // Edits stay public immediately too.
            status: "approved",
        })
            .where(eq(comments.id, id))
            .returning({
            id: comments.id,
            parentId: comments.parentId,
            authorName: comments.authorName,
            body: comments.body,
            createdAt: comments.createdAt,
            status: comments.status,
        });
        if (!updated)
            throw new ApiError(404, "Comment not found");
        const [post] = await tx
            .select({ slug: posts.slug })
            .from(posts)
            .where(eq(posts.id, owned.postId))
            .limit(1);
        return { updated, slug: post?.slug };
    });
    invalidateComments(result.slug);
    if (result.slug) {
        broadcast({ type: "comments", slug: result.slug, action: "updated", id: result.updated.id });
    }
    return { ...result.updated, mine: true, replies: [] };
}
export async function deleteOwnComment(id, deviceId) {
    if (!deviceId || deviceId.length > 120) {
        throw new ApiError(403, "This browser cannot delete comments");
    }
    const result = await db().transaction(async (tx) => {
        const [owned] = await tx
            .select({ id: comments.id, deviceId: comments.deviceId, postId: comments.postId })
            .from(comments)
            .where(eq(comments.id, id))
            .limit(1);
        if (!owned)
            throw new ApiError(404, "Comment not found");
        if (owned.deviceId !== deviceId) {
            throw new ApiError(403, "You can only delete your own comment");
        }
        const [deleted] = await tx
            .delete(comments)
            .where(eq(comments.id, id))
            .returning({ id: comments.id });
        if (!deleted)
            throw new ApiError(404, "Comment not found");
        const [post] = await tx
            .select({ slug: posts.slug })
            .from(posts)
            .where(eq(posts.id, owned.postId))
            .limit(1);
        return { deleted, slug: post?.slug };
    });
    invalidateComments(result.slug);
    if (result.slug) {
        broadcast({ type: "comments", slug: result.slug, action: "deleted", id: result.deleted.id });
    }
    return result.deleted;
}
//# sourceMappingURL=comment.service.js.map