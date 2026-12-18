import { Router } from "express";
import * as commentController from "../controllers/comment.controller.js";
export const commentRouter = Router();
// Public: list approved comments, post, and edit/delete your own comment
commentRouter.get("/post/:slug", commentController.listForPost);
commentRouter.post("/post/:slug", commentController.create);
commentRouter.patch("/:id", commentController.updateOwn);
commentRouter.delete("/:id", commentController.removeOwn);
//# sourceMappingURL=comment.routes.js.map