import { Router } from "express";
import * as uploadController from "../controllers/upload.controller.js";
import { requireAuth } from "../middleware/auth.js";
export const uploadRouter = Router();
// Admin-only: get signed Cloudinary upload details / R2 presigned URL
uploadRouter.post("/presign", requireAuth(["admin"]), uploadController.createPresignedUpload);
// Admin-only: remove an old Cloudinary image when a post/gallery changes
uploadRouter.delete("/image", requireAuth(["admin"]), uploadController.deleteUploadedImage);
//# sourceMappingURL=upload.routes.js.map