import { z } from "zod";
import { asyncHandler, ok } from "../lib/http.js";
import * as postService from "../services/post.service.js";
const categorySchema = z.enum(["entertainment", "futo-gist", "news", "sports", "academics", "finance"]);
const statusSchema = z.enum(["draft", "published"]);
const commentModeSchema = z.enum(["open", "locked", "off"]);
export const listPosts = asyncHandler(async (req, res) => {
    const query = z
        .object({
        category: categorySchema.optional(),
        q: z.string().optional(),
        status: statusSchema.optional(),
        limit: z.coerce.number().optional(),
        offset: z.coerce.number().optional(),
    })
        .parse(req.query);
    const result = await postService.listPosts(query);
    ok(res, result);
});
export const getTrending = asyncHandler(async (req, res) => {
    const { limit } = z.object({ limit: z.coerce.number().optional() }).parse(req.query);
    const items = await postService.getTrendingPosts(limit ?? 5);
    ok(res, { items });
});
export const getPostBySlug = asyncHandler(async (req, res) => {
    const { slug } = z.object({ slug: z.string().min(1) }).parse(req.params);
    const post = await postService.getPostWithApprovedComments(slug);
    ok(res, post);
});
export const getRelated = asyncHandler(async (req, res) => {
    const { slug } = z.object({ slug: z.string().min(1) }).parse(req.params);
    const { limit } = z.object({ limit: z.coerce.number().optional() }).parse(req.query);
    const items = await postService.getRelatedPosts(slug, limit ?? 3);
    ok(res, { items });
});
export const createPost = asyncHandler(async (req, res) => {
    const body = z
        .object({
        slug: z.string().min(1).max(220).optional(),
        title: z.string().min(1).max(220),
        excerpt: z.string().min(1),
        body: z.array(z.string().min(1)).min(1),
        category: categorySchema,
        status: statusSchema.default("draft"),
        commentMode: commentModeSchema.default("open"),
        pinnedHero: z.boolean().default(false),
        coverImage: z.string().url(),
        gallery: z.array(z.object({ url: z.string().url(), alt: z.string().min(1) })).default([]),
        tags: z.array(z.string().min(1)).default([]),
        readTimeMin: z.number().int().positive().default(2),
        author: z.string().min(1).max(120).default("MSROC Team"),
        publishedAt: z.coerce.date().nullable().optional(),
    })
        .parse(req.body);
    const created = await postService.createPost(body);
    ok(res, created, 201);
});
export const updatePost = asyncHandler(async (req, res) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const body = z
        .object({
        slug: z.string().min(1).max(220).optional(),
        title: z.string().min(1).max(220).optional(),
        excerpt: z.string().min(1).optional(),
        body: z.array(z.string().min(1)).min(1).optional(),
        category: categorySchema.optional(),
        status: statusSchema.optional(),
        commentMode: commentModeSchema.optional(),
        pinnedHero: z.boolean().optional(),
        coverImage: z.string().url().optional(),
        gallery: z.array(z.object({ url: z.string().url(), alt: z.string().min(1) })).optional(),
        tags: z.array(z.string().min(1)).optional(),
        readTimeMin: z.number().int().positive().optional(),
        author: z.string().min(1).max(120).optional(),
        publishedAt: z.coerce.date().nullable().optional(),
    })
        .parse(req.body);
    const updated = await postService.updatePost(id, body);
    ok(res, updated);
});
export const deletePost = asyncHandler(async (req, res) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const deleted = await postService.deletePost(id);
    ok(res, { id: deleted.id, deleted: true });
});
export const trackView = asyncHandler(async (req, res) => {
    const { slug } = z.object({ slug: z.string().min(1) }).parse(req.params);
    const { deviceId } = z
        .object({ deviceId: z.string().max(120).optional() })
        .parse(req.body ?? {});
    const result = await postService.incrementView(slug, deviceId);
    ok(res, result);
});
export const likePost = asyncHandler(async (req, res) => {
    const { slug } = z.object({ slug: z.string().min(1) }).parse(req.params);
    const { action, deviceId } = z
        .object({
        action: z.enum(["like", "unlike"]).default("like"),
        deviceId: z.string().max(120).optional(),
    })
        .parse(req.body ?? {});
    const result = await postService.toggleLike(slug, action, deviceId);
    ok(res, result);
});
//# sourceMappingURL=post.controller.js.map