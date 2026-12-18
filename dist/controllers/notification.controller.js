import { z } from "zod";
import { asyncHandler, ok } from "../lib/http.js";
import * as notificationService from "../services/notification.service.js";
export const registerToken = asyncHandler(async (req, res) => {
    const body = z
        .object({
        token: z.string().min(1),
        platform: z.enum(["web", "android", "ios"]).optional(),
        deviceId: z.string().max(120).optional(),
        userAgent: z.string().max(500).optional(),
    })
        .parse(req.body);
    const saved = await notificationService.registerPushToken(body);
    ok(res, { id: saved.id, active: saved.isActive }, 201);
});
export const unregisterToken = asyncHandler(async (req, res) => {
    const { token } = z.object({ token: z.string().min(1) }).parse(req.body);
    const result = await notificationService.unregisterPushToken(token);
    ok(res, { removed: Boolean(result) });
});
export const send = asyncHandler(async (req, res) => {
    const body = z
        .object({
        title: z.string().min(1).max(200),
        body: z.string().min(1).max(1000),
        url: z.string().url().optional(),
        postId: z.string().uuid().optional(),
        topic: z.string().max(120).optional(),
    })
        .parse(req.body);
    const result = await notificationService.sendPushNotification(body);
    ok(res, result);
});
export const logs = asyncHandler(async (req, res) => {
    const { limit } = z.object({ limit: z.coerce.number().optional() }).parse(req.query);
    const items = await notificationService.listNotificationLogs(limit ?? 50);
    ok(res, { items });
});
//# sourceMappingURL=notification.controller.js.map