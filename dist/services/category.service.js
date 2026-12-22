import { asc, eq, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { categories } from "../db/schema.js";
import { cached, invalidateCategories } from "../lib/cache.js";
import { ApiError } from "../lib/http.js";
import { broadcast } from "../realtime.js";
export const DEFAULT_CATEGORIES = [
    { slug: "entertainment", label: "Entertainment", sortOrder: 1 },
    { slug: "news", label: "News", sortOrder: 2 },
    { slug: "sports", label: "Sports", sortOrder: 3 },
    { slug: "academics", label: "Academics", sortOrder: 4 },
    { slug: "finance", label: "Finance", sortOrder: 5 },
];
function slugify(input) {
    return input
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 60);
}
// Seed defaults once per instance, not on every request.
let seedPromise = null;
export async function ensureDefaultCategories() {
    if (!seedPromise) {
        seedPromise = (async () => {
            for (const cat of DEFAULT_CATEGORIES) {
                await db()
                    .insert(categories)
                    .values(cat)
                    .onConflictDoNothing({ target: categories.slug });
            }
        })().catch((err) => {
            seedPromise = null; // allow retry after a transient DB failure
            throw err;
        });
    }
    return seedPromise;
}
export async function listCategories() {
    await ensureDefaultCategories();
    return cached("categories:list", 60, () => db().select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.label)));
}
export async function createCategory(input) {
    await ensureDefaultCategories();
    const label = input.label.trim();
    if (!label)
        throw new ApiError(400, "Category name is required");
    const slug = slugify(input.slug || label);
    if (!slug)
        throw new ApiError(400, "Category slug is invalid");
    const [existing] = await db().select().from(categories).where(eq(categories.slug, slug)).limit(1);
    if (existing)
        throw new ApiError(409, "A category with this name/slug already exists");
    // Try to extend Postgres enum so posts can use the new category.
    // NOTE: ALTER TYPE ADD VALUE cannot run inside a transaction on some PG setups.
    // If this fails, category is still saved in the categories table, but publishing
    // posts in this category may require a DB migration (enum -> varchar).
    try {
        await db().execute(sql.raw(`ALTER TYPE post_category ADD VALUE IF NOT EXISTS '${slug.replace(/'/g, "''")}'`));
    }
    catch {
        // ignore - category row is created below
    }
    const rows = await db().select().from(categories);
    const sortOrder = rows.length;
    const [created] = await db().insert(categories).values({ slug, label, sortOrder }).returning();
    invalidateCategories();
    broadcast({ type: "content" });
    return created;
}
export async function updateCategory(id, input) {
    await ensureDefaultCategories();
    const [existing] = await db().select().from(categories).where(eq(categories.id, id)).limit(1);
    if (!existing)
        throw new ApiError(404, "Category not found");
    const label = typeof input.label === "string" ? input.label.trim() : existing.label;
    if (!label)
        throw new ApiError(400, "Category name is required");
    const [updated] = await db()
        .update(categories)
        .set({
        label,
        sortOrder: typeof input.sortOrder === "number" ? input.sortOrder : existing.sortOrder,
        updatedAt: new Date(),
    })
        .where(eq(categories.id, id))
        .returning();
    invalidateCategories();
    broadcast({ type: "content" });
    return updated;
}
export async function getCategoryBySlug(slug) {
    const all = await listCategories();
    return all.find((c) => c.slug === slug) ?? null;
}
//# sourceMappingURL=category.service.js.map