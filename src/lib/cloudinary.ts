import { createHash } from "node:crypto";
import { env } from "../config/env.js";
import { ApiError } from "../lib/http.js";

function sign(params: Record<string, string>) {
  const e = env();
  const sorted = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(sorted + e.CLOUDINARY_API_SECRET).digest("hex");
}

export function cloudinaryConfigured() {
  const p = process.env;
  return !!(p.CLOUDINARY_CLOUD_NAME && p.CLOUDINARY_API_KEY && p.CLOUDINARY_API_SECRET);
}

export function createCloudinaryUploadSignature(opts: { folder?: string }) {
  const e = env();
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const folder = opts.folder || e.CLOUDINARY_FOLDER || "sensational-media";
  const params: Record<string, string> = { timestamp, folder };
  const signature = sign(params);
  return {
    provider: "cloudinary" as const,
    cloudName: e.CLOUDINARY_CLOUD_NAME,
    apiKey: e.CLOUDINARY_API_KEY,
    timestamp,
    folder,
    signature,
    uploadUrl: `https://api.cloudinary.com/v1_1/${e.CLOUDINARY_CLOUD_NAME}/image/upload`,
  };
}

export function cloudinaryPublicUrl(publicId: string) {
  const e = env();
  const cloud = e.CLOUDINARY_CLOUD_NAME;
  return `https://res.cloudinary.com/${cloud}/image/upload/${publicId.replace(/^\//, "")}`;
}

export function cloudinaryPublicIdFromUrl(url: string): string | null {
  const clean = url.split("?")[0];
  const marker = "/image/upload/";
  const index = clean.indexOf(marker);
  if (index < 0) return null;
  const publicId = clean
    .slice(index + marker.length)
    .replace(/^v\d+\//, "")
    .replace(/\.[^/.]+$/, "");
  return publicId || null;
}

export async function deleteCloudinaryImage(url: string) {
  const publicId = cloudinaryPublicIdFromUrl(url);
  if (!publicId) {
    throw new ApiError(400, "That is not a Cloudinary image URL");
  }

  const e = env();
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = sign({ public_id: publicId, timestamp, invalidate: "true" });

  const form = new FormData();
  form.append("api_key", e.CLOUDINARY_API_KEY);
  form.append("public_id", publicId);
  form.append("timestamp", timestamp);
  form.append("invalidate", "true");
  form.append("signature", signature);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${e.CLOUDINARY_CLOUD_NAME}/image/destroy`,
    { method: "POST", body: form },
  );
  const data = (await res.json().catch(() => ({}))) as {
    result?: string;
    error?: { message?: string };
  };

  if (!res.ok || data.result !== "ok") {
    throw new ApiError(502, data.error?.message || `Cloudinary delete failed (${res.status})`);
  }

  return { deleted: true, publicId, result: data.result };
}
