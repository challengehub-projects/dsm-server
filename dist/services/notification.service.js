import { desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { notificationLogs, pushTokens } from "../db/schema.js";
import { isFirebaseConfigured, messaging } from "../lib/firebase.js";
import { ApiError } from "../lib/http.js";
export async function registerPushToken(input) {
    const token = input.token.trim();
    if (!token)
        throw new ApiError(400, "Token is required");
    const [existing] = await db().select().from(pushTokens).where(eq(pushTokens.token, token)).limit(1);
    if (existing) {
        const [updated] = await db()
            .update(pushTokens)
            .set({
            isActive: true,
            platform: input.platform ?? existing.platform,
            deviceId: input.deviceId?.slice(0, 120) ?? existing.deviceId,
            userAgent: input.userAgent ?? existing.userAgent,
            lastSeenAt: new Date(),
        })
            .where(eq(pushTokens.id, existing.id))
            .returning();
        return updated;
    }
    const [created] = await db()
        .insert(pushTokens)
        .values({
        token,
        platform: input.platform ?? "web",
        deviceId: input.deviceId?.slice(0, 120) ?? null,
        userAgent: input.userAgent ?? null,
        isActive: true,
        lastSeenAt: new Date(),
    })
        .returning();
    return created;
}
export async function unregisterPushToken(token) {
    const [updated] = await db()
        .update(pushTokens)
        .set({ isActive: false })
        .where(eq(pushTokens.token, token))
        .returning({ id: pushTokens.id });
    return updated ?? null;
}
export async function listActiveTokens(limit = 1000) {
    return db()
        .select({ token: pushTokens.token, id: pushTokens.id })
        .from(pushTokens)
        .where(eq(pushTokens.isActive, true))
        .limit(limit);
}
function chunk(arr, size) {
    const out = [];
    for (let i = 0; i < arr.length; i += size)
        out.push(arr.slice(i, i + size));
    return out;
}
export async function sendPushNotification(input) {
    if (!isFirebaseConfigured()) {
        throw new ApiError(503, "Firebase is not configured on the server");
    }
    const title = input.title.trim();
    const body = input.body.trim();
    if (!title || !body)
        throw new ApiError(400, "title and body are required");
    const data = {};
    if (input.url)
        data.url = input.url;
    if (input.postId)
        data.postId = input.postId;
    let successCount = 0;
    let failureCount = 0;
    let errorMsg = null;
    try {
        if (input.topic) {
            const res = await messaging().send({
                topic: input.topic,
                notification: { title, body },
                data,
                webpush: input.url ? { fcmOptions: { link: input.url } } : undefined,
            });
            successCount = res ? 1 : 0;
            await db().insert(notificationLogs).values({
                title,
                body,
                target: "topic",
                topic: input.topic,
                postId: input.postId || null,
                status: "sent",
                successCount,
                failureCount,
            });
            return { successCount, failureCount, messageId: res };
        }
        const tokens = (await listActiveTokens(5000)).map((t) => t.token);
        if (tokens.length === 0) {
            await db().insert(notificationLogs).values({
                title,
                body,
                target: "all",
                postId: input.postId || null,
                status: "sent",
                successCount: 0,
                failureCount: 0,
                error: "No active tokens",
            });
            return { successCount: 0, failureCount: 0, message: "No active tokens" };
        }
        // Firebase sendEachForMulticast supports up to 500 tokens per call.
        const batches = chunk(tokens, 500);
        const invalidTokens = [];
        for (const batch of batches) {
            const res = await messaging().sendEachForMulticast({
                tokens: batch,
                notification: { title, body },
                data,
                webpush: input.url ? { fcmOptions: { link: input.url } } : undefined,
            });
            successCount += res.successCount;
            failureCount += res.failureCount;
            res.responses.forEach((r, idx) => {
                if (!r.success) {
                    const code = r.error?.code;
                    // Clean up dead tokens.
                    if (code === "messaging/registration-token-not-registered" ||
                        code === "messaging/invalid-registration-token") {
                        invalidTokens.push(batch[idx]);
                    }
                }
            });
        }
        if (invalidTokens.length > 0) {
            await Promise.all(invalidTokens.map((t) => db().update(pushTokens).set({ isActive: false }).where(eq(pushTokens.token, t))));
        }
        const status = failureCount > 0 && successCount > 0 ? "partial" : failureCount > 0 ? "failed" : "sent";
        await db().insert(notificationLogs).values({
            title,
            body,
            target: "all",
            postId: input.postId || null,
            status,
            successCount,
            failureCount,
        });
        return { successCount, failureCount, invalidTokensRemoved: invalidTokens.length, status };
    }
    catch (err) {
        errorMsg = err instanceof Error ? err.message : "Unknown error";
        await db().insert(notificationLogs).values({
            title,
            body,
            target: input.topic ? "topic" : "all",
            topic: input.topic ?? null,
            postId: input.postId || null,
            status: "failed",
            successCount,
            failureCount,
            error: errorMsg,
        });
        throw err;
    }
}
export async function listNotificationLogs(limit = 50) {
    return db()
        .select()
        .from(notificationLogs)
        .orderBy(desc(notificationLogs.createdAt))
        .limit(Math.min(Math.max(limit, 1), 200));
}
//# sourceMappingURL=notification.service.js.map