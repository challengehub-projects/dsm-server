import { readFileSync } from "node:fs";
import { db } from "./index.js";
import { comments, posts } from "./schema.js";
const demoPosts = JSON.parse(readFileSync(new URL("./demo-posts.json", import.meta.url), "utf8"));
function toDate(value) {
    if (!value)
        return null;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
}
async function seed() {
    const values = demoPosts.map((p) => ({
        slug: p.slug,
        title: p.title,
        excerpt: p.excerpt,
        body: p.body,
        category: p.category,
        status: p.status,
        commentMode: p.commentMode,
        pinnedHero: p.pinnedHero,
        coverImage: p.coverImage,
        gallery: p.gallery,
        tags: p.tags,
        readTimeMin: p.readTimeMin,
        author: p.author,
        publishedAt: toDate(p.publishedAt),
        views: p.views,
        likes: p.likes,
    }));
    const inserted = await db()
        .insert(posts)
        .values(values)
        .onConflictDoNothing({ target: posts.slug })
        .returning({ id: posts.id, slug: posts.slug });
    const bySlug = new Map(inserted.map((p) => [p.slug, p.id]));
    const commentRows = demoPosts.flatMap((p) => p.comments
        .filter((c) => c.status === "approved" && bySlug.has(p.slug))
        .map((c) => ({
        postId: bySlug.get(p.slug),
        authorName: c.authorName,
        body: c.body,
        status: "approved",
        createdAt: toDate(c.createdAt) ?? new Date(),
    })));
    if (commentRows.length)
        await db().insert(comments).values(commentRows);
    console.log(`Seeded ${inserted.length} posts and ${commentRows.length} comments.`);
    await process.exit(0);
}
seed().catch((err) => {
    console.error(err);
    process.exit(1);
});
//# sourceMappingURL=seed-posts.js.map