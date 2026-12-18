import { z } from "zod";
import { asyncHandler, ok } from "../lib/http.js";
import * as commentService from "../services/comment.service.js";
export const listForPost = asyncHandler(async (req, res) => {
    const { slug } = z.object({ slug: z.string().min(1) }).parse(req.params);
    const { deviceId, includeMine } = z
        .object({
        deviceId: z.string().max(120).optional(),
        includeMine: z.enum(["1", "true"]).optional().transform((v) => v === "1" || v === "true"),
    })
        .parse(req.query);
    const items = await commentService.listApprovedComments(slug, deviceId, includeMine);
    ok(res, { items });
});
export const create = asyncHandler(async (req, res) => {
    const { slug } = z.object({ slug: z.string().min(1) }).parse(req.params);
    const body = z
        .object({
        authorName: z.string().max(80).optional(),
        body: z.string().min(2).max(2000),
        deviceId: z.string().max(120).optional(),
        parentId: z.string().uuid().nullable().optional(),
    })
        .parse(req.body);
    const created = await commentService.createComment({ postSlug: slug, ...body });
    ok(res, created, 201);
});
export const listPending = asyncHandler(async (req, res) => {
    const { limit } = z.object({ limit: z.coerce.number().optional() }).parse(req.query);
    const items = await commentService.listPendingComments(limit ?? 50);
    ok(res, { items });
});
export const moderate = asyncHandler(async (req, res) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const { status } = z.object({ status: z.enum(["approved", "rejected"]) }).parse(req.body);
    const updated = await commentService.moderateComment(id, status);
    ok(res, updated);
});
export const remove = asyncHandler(async (req, res) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const deleted = await commentService.deleteComment(id);
    ok(res, deleted);
});
/** Public: edit/delete only the comment owned by this browser's device id. */
export const updateOwn = asyncHandler(async (req, res) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const body = z
        .object({
        deviceId: z.string().min(1).max(120),
        body: z.string().min(2).max(2000),
        authorName: z.string().max(80).optional(),
    })
        .parse(req.body);
    const updated = await commentService.updateOwnComment(id, body.deviceId, body);
    ok(res, updated);
});
export const removeOwn = asyncHandler(async (req, res) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const body = z.object({ deviceId: z.string().min(1).max(120) }).parse(req.body);
    const deleted = await commentService.deleteOwnComment(id, body.deviceId);
    ok(res, deleted);
});
//# sourceMappingURL=comment.controller.js.map