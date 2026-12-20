import { Router } from "express";
import { z } from "zod";
import { asyncHandler, ok } from "../lib/http.js";
import { requireAuth, signToken } from "../middleware/auth.js";
import { env } from "../config/env.js";
import { cacheStats, clearCache } from "../lib/cache.js";
import * as postController from "../controllers/post.controller.js";
import * as commentController from "../controllers/comment.controller.js";
import * as subscriberController from "../controllers/subscriber.controller.js";
import * as notificationController from "../controllers/notification.controller.js";
import * as newsletterController from "../controllers/newsletter.controller.js";
import * as categoryController from "../controllers/category.controller.js";

export const adminRouter = Router();

/**
 * Simple admin login (single-admin bootstrap).
 * For production, replace with DB-backed admin users.
 * Set ADMIN_EMAIL and ADMIN_PASSWORD in env.
 */
adminRouter.post(
  "/login",
  asyncHandler(async (req, res) => {
    const body = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
    // Temporary bootstrap credentials — override with ADMIN_EMAIL / ADMIN_PASSWORD in production.
    const adminEmail = process.env.ADMIN_EMAIL || "admin@sensationalmedia.ng";
    const adminPassword = process.env.ADMIN_PASSWORD || "12345678";
    if (body.email !== adminEmail || body.password !== adminPassword) {
      return ok(res, { error: "Invalid credentials" }, 401);
    }
    const token = signToken({ sub: "admin-1", role: "admin", email: adminEmail });
    ok(res, { token, role: "admin", email: adminEmail });
  }),
);

// Posts (admin)
adminRouter.get("/posts", requireAuth(["admin"]), postController.listPosts);
adminRouter.post("/posts", requireAuth(["admin"]), postController.createPost);
adminRouter.patch("/posts/:id", requireAuth(["admin"]), postController.updatePost);
adminRouter.delete("/posts/:id", requireAuth(["admin"]), postController.deletePost);

// Categories (admin) - create/edit only; no delete because posts are tied to categories
adminRouter.get("/categories", requireAuth(["admin"]), categoryController.list);
adminRouter.post("/categories", requireAuth(["admin"]), categoryController.create);
adminRouter.patch("/categories/:id", requireAuth(["admin"]), categoryController.update);

// Comments moderation
adminRouter.get("/comments/pending", requireAuth(["admin", "moderator"]), commentController.listPending);
adminRouter.patch("/comments/:id", requireAuth(["admin", "moderator"]), commentController.moderate);
adminRouter.delete("/comments/:id", requireAuth(["admin", "moderator"]), commentController.remove);

// Subscribers
adminRouter.get("/subscribers", requireAuth(["admin"]), subscriberController.list);

// Push notifications
adminRouter.post("/notifications/send", requireAuth(["admin"]), notificationController.send);
adminRouter.get("/notifications/logs", requireAuth(["admin"]), notificationController.logs);

// Newsletter (Resend) - batched; respects 100/day free tier via maxRecipients
adminRouter.post("/newsletter/broadcast", requireAuth(["admin"]), newsletterController.broadcast);

// Cache controls for the single-instance NodeCache layer
adminRouter.get("/cache/stats", requireAuth(["admin"]), (_req, res) => ok(res, cacheStats()));
adminRouter.post("/cache/clear", requireAuth(["admin"]), (_req, res) => {
  clearCache();
  ok(res, { cleared: true });
});
