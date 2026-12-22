import { and, count, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { posts, comments, postLikes, postViews } from "../db/schema.js";
import { ApiError } from "../lib/http.js";
import { cached, cacheTtl, invalidatePosts } from "../lib/cache.js";
import { broadcast } from "../realtime.js";
import { envUnsafe } from "../config/env.js";
import { isFirebaseConfigured } from "../lib/firebase.js";
import { sendPushNotification } from "./notification.service.js";
/** Cards need the same comment number as the post page, so every list query
 * attaches a real approved-comment count instead of leaving comments empty. */
async function withCommentCounts(items) {
    if (!items.length)
        return items.map((item) => ({ ...item, commentCount: 0 }));
    const rows = await db()
        .select({ postId: comments.postId, total: count() })
        .from(comments)
        .where(and(inArray(comments.postId, items.map((item) => item.id)), eq(comments.status, "approved")))
        .groupBy(comments.postId);
    const byPost = new Map(rows.map((row) => [row.postId, Number(row.total)]));
    return items.map((item) => ({ ...item, commentCount: byPost.get(item.id) ?? 0 }));
}
function siteUrl() {
    const raw = (envUnsafe().PUBLIC_SITE_URL || "https://sensational-media-23om.vercel.app").trim();
    return raw.replace(/\/$/, "");
}
function excerptFromBody(body, fallback = "Fresh gist just dropped. Tap to read the full story.") {
    if (!Array.isArray(body))
        return fallback;
    const first = body.find((p) => typeof p === "string" && p.trim().length > 0);
    if (!first)
        return fallback;
    const clean = first.replace(/\s+/g, " ").trim();
    return clean.length > 140 ? `${clean.slice(0, 137).trimEnd()}...` : clean;
}
async function notifyPostPublished(post) {
    if (!isFirebaseConfigured())
        return;
    const postTitle = post.title?.trim() || "New story on Sensational Media";
    const teaser = (post.excerpt || "").trim() || excerptFromBody(post.body);
    const body = `${teaser} Tap to read before everyone else.`;
    try {
        const result = await sendPushNotification({
            title: `🔥 ${postTitle}`,
            body: body.length > 180 ? `${body.slice(0, 177).trimEnd()}...` : body,
            url: `${siteUrl()}/post/${post.slug}`,
            postId: post.id,
        });
        console.log(`[push] sent for post ${post.slug}`, result);
    }
    catch (err) {
        console.error("[push] failed to send post notification", err);
    }
}
export async function listPosts(input) {
    const limit = Math.min(Math.max(input.limit ?? 20, 1), 100);
    const offset = Math.max(input.offset ?? 0, 0);
    const key = `posts:list:${input.category ?? "all"}:${input.q ?? ""}:${input.status ?? "all"}:${limit}:${offset}`;
    return cached(key, cacheTtl.list, async () => {
        const where = [];
        if (input.status)
            where.push(eq(posts.status, input.status));
        if (input.category)
            where.push(eq(posts.category, input.category));
        if (input.q) {
            const q = `%${input.q.trim()}%`;
            where.push(or(ilike(posts.title, q), ilike(posts.excerpt, q)));
        }
        const condition = where.length ? and(...where) : undefined;
        const items = await db()
            .select()
            .from(posts)
            .where(condition)
            .orderBy(desc(posts.pinnedHero), desc(posts.publishedAt), desc(posts.createdAt))
            .limit(limit)
            .offset(offset);
        return { items: await withCommentCounts(items), limit, offset };
    });
}
export async function getPostBySlug(slug) {
    return cached(`post:raw:${slug}`, cacheTtl.post, async () => {
        const [post] = await db().select().from(posts).where(eq(posts.slug, slug)).limit(1);
        if (!post)
            throw new ApiError(404, "Post not found");
        return post;
    });
}
export async function getPostById(id) {
    const [post] = await db().select().from(posts).where(eq(posts.id, id)).limit(1);
    if (!post)
        throw new ApiError(404, "Post not found");
    return post;
}
export async function listPublishedByCategory(category, limit = 20) {
    return cached(`posts:category:${category}:${limit}`, cacheTtl.list, async () => {
        const items = await db()
            .select()
            .from(posts)
            .where(and(eq(posts.status, "published"), eq(posts.category, category)))
            .orderBy(desc(posts.publishedAt), desc(posts.createdAt))
            .limit(Math.min(Math.max(limit, 1), 100));
        return withCommentCounts(items);
    });
}
export async function getTrendingPosts(limit = 5) {
    return cached(`posts:trending:${limit}`, cacheTtl.trending, async () => {
        const items = await db()
            .select()
            .from(posts)
            .where(eq(posts.status, "published"))
            .orderBy(desc(posts.views), desc(posts.publishedAt))
            .limit(Math.min(Math.max(limit, 1), 20));
        return withCommentCounts(items);
    });
}
function slugify(input) {
    return input
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 200);
}
function estimateReadTimeMin(body, fallback = 2) {
    const words = (body ?? []).join(" ").trim().split(/\s+/).filter(Boolean).length;
    if (!words)
        return fallback;
    return Math.max(1, Math.ceil(words / 200));
}
async function ensureUniqueSlug(base, excludeId) {
    const clean = slugify(base) || `post-${Date.now().toString(36)}`;
    let candidate = clean;
    let n = 2;
    // eslint-disable-next-line no-constant-condition
    while (true) {
        const [existing] = await db().select({ id: posts.id }).from(posts).where(eq(posts.slug, candidate)).limit(1);
        if (!existing || existing.id === excludeId)
            return candidate;
        candidate = `${clean}-${n++}`;
    }
}
export async function createPost(input) {
    const slug = await ensureUniqueSlug(input.slug || input.title);
    const publishedAt = input.status === "published" ? (input.publishedAt ?? new Date()) : input.publishedAt ?? null;
    const readTimeMin = estimateReadTimeMin(input.body, input.readTimeMin ?? 2);
    try {
        const [created] = await db()
            .insert(posts)
            .values({
            ...input,
            readTimeMin,
            slug,
            publishedAt,
            updatedAt: new Date(),
        })
            .returning();
        invalidatePosts();
        broadcast({ type: "content" });
        if (created.status === "published") {
            void notifyPostPublished(created);
        }
        return created;
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("invalid input value for enum") && msg.includes("post_category")) {
            throw new ApiError(400, "This category is not enabled in the database yet. Use an existing category, or run a DB migration to support custom category slugs.");
        }
        throw err;
    }
}
export async function updatePost(id, input) {
    const existing = await getPostById(id);
    let slug = existing.slug;
    if (input.slug)
        slug = await ensureUniqueSlug(input.slug, id);
    else if (input.title && !existing.slug)
        slug = await ensureUniqueSlug(input.title, id);
    const nextStatus = input.status ?? existing.status;
    let publishedAt = input.publishedAt ?? existing.publishedAt;
    if (nextStatus === "published" && !publishedAt)
        publishedAt = new Date();
    // If pinning hero, unpin others.
    if (input.pinnedHero === true) {
        await db().update(posts).set({ pinnedHero: false, updatedAt: new Date() }).where(eq(posts.pinnedHero, true));
    }
    const readTimeMin = input.body
        ? estimateReadTimeMin(input.body, existing.readTimeMin)
        : input.readTimeMin;
    const [updated] = await db()
        .update(posts)
        .set({
        ...input,
        ...(readTimeMin !== undefined ? { readTimeMin } : {}),
        slug,
        publishedAt,
        updatedAt: new Date(),
    })
        .where(eq(posts.id, id))
        .returning();
    invalidatePosts();
    broadcast({ type: "content" });
    const justPublished = existing.status !== "published" && updated.status === "published";
    if (justPublished) {
        void notifyPostPublished(updated);
    }
    return updated;
}
export async function deletePost(id) {
    const existing = await getPostById(id);
    await db().delete(posts).where(eq(posts.id, id));
    invalidatePosts();
    broadcast({ type: "content" });
    return existing;
}
/** Atomic per-browser view. A repeat request never increments the counter. */
export async function incrementView(slug, deviceId) {
    const result = await db().transaction(async (tx) => {
        const [post] = await tx
            .select({ id: posts.id, status: posts.status })
            .from(posts)
            .where(eq(posts.slug, slug))
            .limit(1);
        if (!post || post.status !== "published")
            throw new ApiError(404, "Post not found");
        let counted = false;
        if (deviceId && deviceId.length <= 120) {
            const inserted = await tx
                .insert(postViews)
                .values({ postId: post.id, deviceId })
                .onConflictDoNothing()
                .returning({ id: postViews.id });
            counted = inserted.length > 0;
        }
        else {
            // No browser key: keep the old behaviour rather than dropping the view.
            counted = true;
        }
        if (counted) {
            await tx
                .update(posts)
                .set({ views: sql `${posts.views} + 1` })
                .where(eq(posts.id, post.id));
        }
        const [updated] = await tx
            .select({ id: posts.id, views: posts.views })
            .from(posts)
            .where(eq(posts.id, post.id))
            .limit(1);
        return { id: updated.id, views: updated.views, counted };
    });
    if (result.counted)
        invalidatePosts();
    broadcast({ type: "post", slug, action: "views", value: result.views });
    return { id: result.id, views: result.views };
}
/** Atomic like/unlike. The unique (post, browser) row prevents double likes. */
export async function toggleLike(slug, action, deviceId) {
    if (action === "like" && (!deviceId || deviceId.length > 120)) {
        throw new ApiError(400, "A browser key is required to like a post");
    }
    const result = await db().transaction(async (tx) => {
        const [post] = await tx
            .select({ id: posts.id, status: posts.status })
            .from(posts)
            .where(eq(posts.slug, slug))
            .limit(1);
        if (!post || post.status !== "published")
            throw new ApiError(404, "Post not found");
        let liked = false;
        let changed = false;
        if (action === "like") {
            const inserted = await tx
                .insert(postLikes)
                .values({ postId: post.id, deviceId: deviceId })
                .onConflictDoNothing()
                .returning({ id: postLikes.id });
            liked = inserted.length > 0;
            changed = liked;
            if (liked) {
                await tx
                    .update(posts)
                    .set({ likes: sql `${posts.likes} + 1` })
                    .where(eq(posts.id, post.id));
            }
        }
        else if (deviceId && deviceId.length <= 120) {
            const deleted = await tx
                .delete(postLikes)
                .where(and(eq(postLikes.postId, post.id), eq(postLikes.deviceId, deviceId)))
                .returning({ id: postLikes.id });
            changed = deleted.length > 0;
            if (changed) {
                await tx
                    .update(posts)
                    .set({ likes: sql `GREATEST(${posts.likes} - 1, 0)` })
                    .where(eq(posts.id, post.id));
            }
        }
        const [updated] = await tx
            .select({ id: posts.id, likes: posts.likes })
            .from(posts)
            .where(eq(posts.id, post.id))
            .limit(1);
        return { id: updated.id, likes: updated.likes, liked, changed };
    });
    if (result.changed) {
        invalidatePosts();
        broadcast({ type: "post", slug, action: "likes", value: result.likes });
    }
    return { id: result.id, likes: result.likes, liked: result.liked };
}
export async function getRelatedPosts(slug, limit = 3) {
    return cached(`posts:related:${slug}:${limit}`, cacheTtl.list, async () => {
        const post = await getPostBySlug(slug);
        const items = await db()
            .select()
            .from(posts)
            .where(and(eq(posts.status, "published"), eq(posts.category, post.category), sql `${posts.id} <> ${post.id}`))
            .orderBy(desc(posts.publishedAt))
            .limit(limit);
        return withCommentCounts(items);
    });
}
function buildCommentTree(rows) {
    const byId = new Map();
    for (const row of rows)
        byId.set(row.id, { ...row, replies: [] });
    const roots = [];
    for (const row of rows) {
        const node = byId.get(row.id);
        if (row.parentId && byId.has(row.parentId))
            byId.get(row.parentId).replies.push(node);
        else
            roots.push(node);
    }
    return roots;
}
export async function getPostWithApprovedComments(slug) {
    return cached(`post:full:${slug}`, cacheTtl.fullPost, async () => {
        const post = await getPostBySlug(slug);
        const rows = await db()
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
            .orderBy(desc(comments.createdAt));
        // build tree expects chronological for stable nesting; reverse for newest-first roots while keeping reply order natural
        const roots = buildCommentTree(rows.slice().reverse());
        // newest root comments first
        roots.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
        return { ...post, commentCount: rows.length, comments: roots };
    });
}
//# sourceMappingURL=post.service.js.map