import { Router } from "express";
import * as postController from "../controllers/post.controller.js";
export const postRouter = Router();
// Public
postRouter.get("/", postController.listPosts);
postRouter.get("/trending", postController.getTrending);
postRouter.get("/:slug", postController.getPostBySlug);
postRouter.get("/:slug/related", postController.getRelated);
postRouter.post("/:slug/view", postController.trackView);
postRouter.post("/:slug/like", postController.likePost);
//# sourceMappingURL=post.routes.js.map