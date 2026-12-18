import { envUnsafe } from "../config/env.js";
import { listActiveSubscribers } from "./subscriber.service.js";
/**
 * Resend free tier: 100 emails/day.
 * Strategy: send in batches using BCC so each API call reaches many recipients
 * but counts as emails sent (Resend counts recipients). To stay safe, we:
 * - cap total recipients per run (default 100)
 * - chunk into batches (default 50 per API call, configurable)
 * - allow caller to pass a maxPerDay/batchSize
 *
 * For "message all users" beyond 100/day, run in multiple batches across days
 * (cron/admin trigger). This function reports how many were sent vs skipped.
 */
export async function broadcastNewsletter(input) {
    const apiKey = envUnsafe().RESEND_API_KEY;
    if (!apiKey) {
        throw new Error("RESEND_API_KEY is not configured");
    }
    const from = input.from || envUnsafe().NEWSLETTER_FROM || "Sensational Media <onboarding@resend.dev>";
    const maxRecipients = Math.min(Math.max(input.maxRecipients ?? 100, 1), 100);
    const batchSize = Math.min(Math.max(input.batchSize ?? 50, 1), 50);
    const all = await listActiveSubscribers();
    const emails = all.map((s) => s.email);
    const target = emails.slice(0, maxRecipients);
    const skipped = Math.max(emails.length - target.length, 0);
    const result = { sent: 0, failed: 0, batches: 0, skipped, errors: [] };
    for (let i = 0; i < target.length; i += batchSize) {
        const chunk = target.slice(i, i + batchSize);
        result.batches++;
        try {
            const res = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${apiKey}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    from,
                    to: [from.match(/<([^>]+)>/)?.[1] || "delivered@resend.dev"],
                    bcc: chunk,
                    subject: input.subject,
                    html: input.html,
                }),
            });
            if (!res.ok) {
                const text = await res.text();
                result.failed += chunk.length;
                result.errors.push(`Batch ${result.batches}: ${res.status} ${text}`);
            }
            else {
                // Resend counts each recipient as an email for quota purposes.
                result.sent += chunk.length;
            }
        }
        catch (err) {
            result.failed += chunk.length;
            result.errors.push(`Batch ${result.batches}: ${err instanceof Error ? err.message : "Unknown error"}`);
        }
    }
    return {
        ...result,
        totalActive: emails.length,
        targeted: target.length,
        note: skipped > 0
            ? `Daily cap applied. ${skipped} subscribers not sent in this run. Run again tomorrow or raise maxRecipients (max 100/day on free tier).`
            : "All active subscribers targeted in this run.",
    };
}
//# sourceMappingURL=newsletter.service.js.map