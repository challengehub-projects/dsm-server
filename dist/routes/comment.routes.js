import { Router } from "express";
import * as commentController from "../controllers/comment.controller.js";
export const commentRouter = Router();
// Public: list approved comments for a post, create comment
commentRouter.get("/post/:slug", commentController.listForPost);
commentRouter.post("/post/:slug", commentController.create);
//# sourceMappingURL=comment.routes.js.map