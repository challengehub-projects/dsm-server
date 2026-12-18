import { z } from "zod";
import { asyncHandler, ok } from "../lib/http.js";
import { db } from "../db/index.js";
import { posts } from "../db/schema.js";
import { eq } from "drizzle-orm";
import { fuzzySearchPosts } from "../services/search.service.js";
import { cached, cacheTtl } from "../lib/cache.js";
export const searchPosts = asyncHandler(async (req, res) => {
    const { q, limit } = z
        .object({ q: z.string().default(""), limit: z.coerce.number().optional() })
        .parse(req.query);
    const capped = Math.min(Math.max(limit ?? 20, 1), 100);
    const results = await cached(`search:q:${q}:${capped}`, cacheTtl.search, async () => {
        const corpus = await cached("search:corpus", cacheTtl.corpus, () => db().select().from(posts).where(eq(posts.status, "published")));
        return fuzzySearchPosts(corpus, q, capped);
    });
    ok(res, { items: results, total: results.length, threshold: 0.38 });
});
//# sourceMappingURL=search.controller.js.map