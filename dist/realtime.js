import { WebSocket, WebSocketServer } from "ws";
let wss = null;
const rooms = new Map();
/** Attach the realtime socket to the existing HTTP server (same port as the API). */
export function attachRealtime(server) {
    wss = new WebSocketServer({ server, path: "/api/realtime" });
    wss.on("connection", (socket) => {
        let slug = "";
        socket.on("message", (raw) => {
            try {
                const msg = JSON.parse(raw.toString());
                if (msg.type !== "subscribe" || typeof msg.slug !== "string")
                    return;
                if (slug)
                    rooms.get(slug)?.delete(socket);
                slug = msg.slug.trim().slice(0, 220);
                if (!slug)
                    return;
                if (!rooms.has(slug))
                    rooms.set(slug, new Set());
                rooms.get(slug).add(socket);
            }
            catch {
                // Ignore malformed client messages.
            }
        });
        socket.on("close", () => {
            if (slug)
                rooms.get(slug)?.delete(socket);
        });
        socket.on("error", () => {
            // Closing is handled by the "close" event.
        });
    });
}
/** Send an event to everyone watching a post, or to every client for site-wide changes. */
export function broadcast(event) {
    if (!wss)
        return;
    const payload = JSON.stringify(event);
    const targets = "slug" in event && event.slug ? rooms.get(event.slug) : new Set(wss.clients);
    for (const client of targets ?? []) {
        if (client.readyState !== WebSocket.OPEN)
            continue;
        try {
            client.send(payload);
        }
        catch {
            // A dead socket will be cleaned up by its close handler.
        }
    }
}
//# sourceMappingURL=realtime.js.map