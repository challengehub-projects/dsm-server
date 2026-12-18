import { z } from "zod";
import { asyncHandler, ok } from "../lib/http.js";
import { broadcastNewsletter } from "../services/newsletter.service.js";
export const broadcast = asyncHandler(async (req, res) => {
    const body = z
        .object({
        subject: z.string().min(1).max(200),
        html: z.string().min(1),
        from: z.string().optional(),
        maxRecipients: z.number().int().min(1).max(100).optional(),
        batchSize: z.number().int().min(1).max(50).optional(),
    })
        .parse(req.body);
    const result = await broadcastNewsletter(body);
    ok(res, result);
});
//# sourceMappingURL=newsletter.controller.js.map