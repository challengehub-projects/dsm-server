import type { Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";

export type RealtimeMessage =
  | { type: "comments"; slug: string; action: "created" | "updated" | "deleted"; id?: string }
  | { type: "post"; slug: string; action: "likes" | "views"; value: number }
  | { type: "content" };

let wss: WebSocketServer | null = null;
const rooms = new Map<string, Set<WebSocket>>();

/** Attach the realtime socket to the existing HTTP server (same port as the API). */
export function attachRealtime(server: Server) {
  wss = new WebSocketServer({ server, path: "/api/realtime" });

  wss.on("connection", (socket) => {
    let slug = "";

    socket.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; slug?: string };
        if (msg.type !== "subscribe" || typeof msg.slug !== "string") return;

        if (slug) rooms.get(slug)?.delete(socket);
        slug = msg.slug.trim().slice(0, 220);
        if (!slug) return;
        if (!rooms.has(slug)) rooms.set(slug, new Set());
        rooms.get(slug)!.add(socket);
      } catch {
        // Ignore malformed client messages.
      }
    });

    socket.on("close", () => {
      if (slug) rooms.get(slug)?.delete(socket);
    });

    socket.on("error", () => {
      // Closing is handled by the "close" event.
    });
  });
}

/** Send an event to everyone watching a post, or to every client for site-wide changes. */
export function broadcast(event: RealtimeMessage) {
  if (!wss) return;
  const payload = JSON.stringify(event);
  const targets =
    "slug" in event && event.slug ? rooms.get(event.slug) : new Set(wss.clients);

  for (const client of targets ?? []) {
    if (client.readyState !== WebSocket.OPEN) continue;
    try {
      client.send(payload);
    } catch {
      // A dead socket will be cleaned up by its close handler.
    }
  }
}
