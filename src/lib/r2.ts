import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { env } from "../config/env.js";

let _client: S3Client | null = null;

export function r2() {
  if (_client) return _client;
  const e = env();
  _client = new S3Client({
    region: "auto",
    endpoint: `https://${e.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: e.R2_ACCESS_KEY_ID,
      secretAccessKey: e.R2_SECRET_ACCESS_KEY,
    },
  });
  return _client;
}

export function publicUrlForKey(key: string): string {
  const base = env().R2_PUBLIC_URL.replace(/\/$/, "");
  return `${base}/${key.replace(/^\//, "")}`;
}

export function makeImageKey(filename: string): string {
  const safe = (filename || "image")
    .toLowerCase()
    .replace(/[^a-z0-9.\-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  const stamp = Date.now().toString(36);
  const rand = randomUUID().slice(0, 8);
  return `uploads/${stamp}-${rand}-${safe || "image"}`;
}

export async function createPresignedUpload(opts: {
  key: string;
  contentType: string;
  expiresIn?: number;
}) {
  const e = env();
  const command = new PutObjectCommand({
    Bucket: e.R2_BUCKET_NAME,
    Key: opts.key,
    ContentType: opts.contentType,
    // Public-read is handled by bucket/custom domain config; do not set ACL here for R2.
  });
  const uploadUrl = await getSignedUrl(r2(), command, {
    expiresIn: opts.expiresIn ?? 60 * 5,
  });
  return { uploadUrl, key: opts.key, publicUrl: publicUrlForKey(opts.key) };
}

export async function deleteObject(key: string): Promise<void> {
  const e = env();
  await r2().send(new DeleteObjectCommand({ Bucket: e.R2_BUCKET_NAME, Key: key }));
}

export function keyFromPublicUrl(url: string): string | null {
  try {
    const base = env().R2_PUBLIC_URL.replace(/\/$/, "");
    if (!url.startsWith(base)) return null;
    return url.slice(base.length).replace(/^\//, "");
  } catch {
    return null;
  }
}
