import { z } from "zod";
import { asyncHandler, ok } from "../lib/http.js";
import * as categoryService from "../services/category.service.js";
export const list = asyncHandler(async (_req, res) => {
    const items = await categoryService.listCategories();
    ok(res, { items });
});
export const create = asyncHandler(async (req, res) => {
    const body = z
        .object({
        label: z.string().min(1).max(80),
        slug: z.string().min(1).max(60).optional(),
    })
        .parse(req.body);
    const item = await categoryService.createCategory(body);
    ok(res, item, 201);
});
export const update = asyncHandler(async (req, res) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const body = z
        .object({
        label: z.string().min(1).max(80).optional(),
        sortOrder: z.number().int().min(0).optional(),
    })
        .parse(req.body);
    const item = await categoryService.updateCategory(id, body);
    ok(res, item);
});
//# sourceMappingURL=category.controller.js.map