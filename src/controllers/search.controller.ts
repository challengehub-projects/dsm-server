import { z } from "zod";
import { asyncHandler, ok } from "../lib/http.js";
import { db } from "../db/index.js";
import { posts } from "../db/schema.js";
import { eq } from "drizzle-orm";
import { fuzzySearchPosts } from "../services/search.service.js";

export const searchPosts = asyncHandler(async (req, res) => {
  const { q, limit } = z
    .object({ q: z.string().default(""), limit: z.coerce.number().optional() })
    .parse(req.query);

  const items = await db().select().from(posts).where(eq(posts.status, "published"));
  const results = fuzzySearchPosts(items, q, limit ?? 20);
  ok(res, { items: results, total: results.length, threshold: 0.38 });
});
