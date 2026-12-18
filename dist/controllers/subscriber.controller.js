import { z } from "zod";
import { asyncHandler, ok } from "../lib/http.js";
import * as subscriberService from "../services/subscriber.service.js";
export const subscribe = asyncHandler(async (req, res) => {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const result = await subscriberService.subscribe(email);
    ok(res, result, result.created ? 201 : 200);
});
export const unsubscribe = asyncHandler(async (req, res) => {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const result = await subscriberService.unsubscribe(email);
    ok(res, result);
});
export const list = asyncHandler(async (req, res) => {
    const { limit } = z.object({ limit: z.coerce.number().optional() }).parse(req.query);
    const items = await subscriberService.listSubscribers(limit ?? 200);
    ok(res, { items });
});
//# sourceMappingURL=subscriber.controller.js.map