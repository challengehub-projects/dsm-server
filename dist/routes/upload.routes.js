import { Router } from "express";
import * as uploadController from "../controllers/upload.controller.js";
import { requireAuth } from "../middleware/auth.js";
export const uploadRouter = Router();
// Admin-only: get presigned URL for direct R2 upload
uploadRouter.post("/presign", requireAuth(["admin"]), uploadController.createPresignedUpload);
//# sourceMappingURL=upload.routes.js.map