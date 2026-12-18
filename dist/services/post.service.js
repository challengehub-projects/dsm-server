import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { posts, comments } from "../db/schema.js";
import { ApiError } from "../lib/http.js";
import { cached, cacheTtl, invalidatePosts } from "../lib/cache.js";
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
        return { items, limit, offset };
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
    return cached(`posts:category:${category}:${limit}`, cacheTtl.list, () => db()
        .select()
        .from(posts)
        .where(and(eq(posts.status, "published"), eq(posts.category, category)))
        .orderBy(desc(posts.publishedAt), desc(posts.createdAt))
        .limit(Math.min(Math.max(limit, 1), 100)));
}
export async function getTrendingPosts(limit = 5) {
    return cached(`posts:trending:${limit}`, cacheTtl.trending, () => db()
        .select()
        .from(posts)
        .where(eq(posts.status, "published"))
        .orderBy(desc(posts.views), desc(posts.publishedAt))
        .limit(Math.min(Math.max(limit, 1), 20)));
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
    const [created] = await db()
        .insert(posts)
        .values({
        ...input,
        slug,
        publishedAt,
        updatedAt: new Date(),
    })
        .returning();
    invalidatePosts();
    return created;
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
    const [updated] = await db()
        .update(posts)
        .set({
        ...input,
        slug,
        publishedAt,
        updatedAt: new Date(),
    })
        .where(eq(posts.id, id))
        .returning();
    invalidatePosts();
    return updated;
}
export async function deletePost(id) {
    const existing = await getPostById(id);
    await db().delete(posts).where(eq(posts.id, id));
    invalidatePosts();
    return existing;
}
export async function incrementView(slug) {
    const [updated] = await db()
        .update(posts)
        .set({ views: sql `${posts.views} + 1` })
        .where(and(eq(posts.slug, slug), eq(posts.status, "published")))
        .returning({ id: posts.id, views: posts.views });
    if (!updated)
        throw new ApiError(404, "Post not found");
    invalidatePosts();
    return updated;
}
export async function toggleLike(slug, delta) {
    const [updated] = await db()
        .update(posts)
        .set({ likes: sql `GREATEST(${posts.likes} + ${delta}, 0)` })
        .where(and(eq(posts.slug, slug), eq(posts.status, "published")))
        .returning({ id: posts.id, likes: posts.likes });
    if (!updated)
        throw new ApiError(404, "Post not found");
    invalidatePosts();
    return updated;
}
export async function getRelatedPosts(slug, limit = 3) {
    return cached(`posts:related:${slug}:${limit}`, cacheTtl.list, async () => {
        const post = await getPostBySlug(slug);
        return db()
            .select()
            .from(posts)
            .where(and(eq(posts.status, "published"), eq(posts.category, post.category), sql `${posts.id} <> ${post.id}`))
            .orderBy(desc(posts.publishedAt))
            .limit(limit);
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
        return { ...post, comments: roots };
    });
}
//# sourceMappingURL=post.service.js.map