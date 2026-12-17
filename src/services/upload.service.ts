import { createPresignedUpload, makeImageKey, publicUrlForKey } from "../lib/r2.js";
import { ApiError } from "../lib/http.js";

const ALLOWED = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

export async function createImageUpload(input: { filename: string; contentType: string }) {
  const contentType = input.contentType.toLowerCase().trim();
  if (!ALLOWED.has(contentType)) {
    throw new ApiError(400, `Unsupported content type: ${contentType}`);
  }
  const key = makeImageKey(input.filename || "image");
  const signed = await createPresignedUpload({ key, contentType });
  return signed;
}

export function resolvePublicUrl(key: string) {
  return { key, publicUrl: publicUrlForKey(key) };
}
