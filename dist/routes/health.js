import { Router } from "express";
import { pingDb } from "../db/index.js";
import { isFirebaseConfigured } from "../lib/firebase.js";
export const healthRouter = Router();
healthRouter.get("/", async (_req, res) => {
    let db = "not_configured";
    try {
        if (process.env.DATABASE_URL) {
            await pingDb();
            db = "ok";
        }
    }
    catch {
        db = "error";
    }
    res.json({
        status: "ok",
        service: "sensational-media-server",
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        checks: {
            db,
            firebase: isFirebaseConfigured() ? "configured" : "not_configured",
            r2: process.env.R2_BUCKET_NAME ? "configured" : "not_configured",
        },
    });
});
//# sourceMappingURL=health.js.map