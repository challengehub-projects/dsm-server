import { z } from "zod";
import { asyncHandler, ok } from "../lib/http.js";
import * as uploadService from "../services/upload.service.js";
export const createPresignedUpload = asyncHandler(async (req, res) => {
    const body = z
        .object({
        filename: z.string().min(1).max(200),
        contentType: z.string().min(1).max(120),
    })
        .parse(req.body);
    const result = await uploadService.createImageUpload(body);
    ok(res, result);
});
//# sourceMappingURL=upload.controller.js.map