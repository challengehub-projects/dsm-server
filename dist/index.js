import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { createServer } from "node:http";
import { healthRouter } from "./routes/health.js";
import { postRouter } from "./routes/post.routes.js";
import { commentRouter } from "./routes/comment.routes.js";
import { subscriberRouter } from "./routes/subscriber.routes.js";
import { notificationRouter } from "./routes/notification.routes.js";
import { uploadRouter } from "./routes/upload.routes.js";
import { adminRouter } from "./routes/admin.routes.js";
import { categoryRouter } from "./routes/category.routes.js";
import { Router } from "express";
import * as searchController from "./controllers/search.controller.js";
import { errorHandler, notFound } from "./middleware/error.js";
import { attachRealtime } from "./realtime.js";
dotenv.config();
const app = express();
const port = Number(process.env.PORT) || 4000;
app.use(cors({
    origin: process.env.CORS_ORIGIN?.split(",").map((s) => s.trim()) ?? "http://localhost:3000",
    credentials: true,
}));
app.use(express.json({ limit: "1mb" }));
app.get("/", (_req, res) => {
    res.json({
        name: "DE SENSATIONAL MEDIA API",
        ok: true,
        docs: {
            health: "GET /api/health",
            posts: "GET /api/posts?category=&q=&limit=&offset=",
            post: "GET /api/posts/:slug",
            trending: "GET /api/posts/trending",
            comments: "GET /api/comments/post/:slug",
            subscribe: "POST /api/subscribers/subscribe",
            registerPush: "POST /api/notifications/register",
        },
    });
});
const searchRouter = Router();
searchRouter.get("/", searchController.searchPosts);
app.use("/api/health", healthRouter);
app.use("/api/search", searchRouter);
app.use("/api/posts", postRouter);
app.use("/api/comments", commentRouter);
app.use("/api/subscribers", subscriberRouter);
app.use("/api/notifications", notificationRouter);
app.use("/api/uploads", uploadRouter);
app.use("/api/categories", categoryRouter);
app.use("/api/admin", adminRouter);
app.use(notFound);
app.use(errorHandler);
const server = createServer(app);
attachRealtime(server);
// Keep idle connections warm through the load balancer to avoid constant TLS
// handshakes under heavy traffic; requestTimeout prevents hung sockets.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
server.requestTimeout = 30_000;
server.listen(port, () => {
    console.log(`Sensational Media API listening on http://localhost:${port}`);
    console.log(`Realtime socket available at /api/realtime`);
});
//# sourceMappingURL=index.js.map