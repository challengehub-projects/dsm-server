import { desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { subscribers } from "../db/schema.js";
import { ApiError } from "../lib/http.js";
export async function subscribe(emailRaw) {
    const email = emailRaw.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new ApiError(400, "Invalid email address");
    }
    const [existing] = await db().select().from(subscribers).where(eq(subscribers.email, email)).limit(1);
    if (existing) {
        if (existing.status !== "active") {
            const [updated] = await db()
                .update(subscribers)
                .set({ status: "active" })
                .where(eq(subscribers.id, existing.id))
                .returning();
            return { subscriber: updated, created: false };
        }
        return { subscriber: existing, created: false };
    }
    const [created] = await db().insert(subscribers).values({ email, status: "active" }).returning();
    return { subscriber: created, created: true };
}
export async function unsubscribe(emailRaw) {
    const email = emailRaw.trim().toLowerCase();
    const [updated] = await db()
        .update(subscribers)
        .set({ status: "unsubscribed" })
        .where(eq(subscribers.email, email))
        .returning();
    if (!updated)
        throw new ApiError(404, "Subscriber not found");
    return updated;
}
export async function listSubscribers(limit = 200) {
    return db()
        .select()
        .from(subscribers)
        .orderBy(desc(subscribers.createdAt))
        .limit(Math.min(Math.max(limit, 1), 1000));
}
export async function listActiveSubscribers() {
    return db().select().from(subscribers).where(eq(subscribers.status, "active"));
}
//# sourceMappingURL=subscriber.service.js.map