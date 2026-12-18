import { createHash } from "node:crypto";
import { env } from "../config/env.js";
function sign(params) {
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
export function createCloudinaryUploadSignature(opts) {
    const e = env();
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const folder = opts.folder || e.CLOUDINARY_FOLDER || "sensational-media";
    const params = { timestamp, folder };
    const signature = sign(params);
    return {
        provider: "cloudinary",
        cloudName: e.CLOUDINARY_CLOUD_NAME,
        apiKey: e.CLOUDINARY_API_KEY,
        timestamp,
        folder,
        signature,
        uploadUrl: `https://api.cloudinary.com/v1_1/${e.CLOUDINARY_CLOUD_NAME}/image/upload`,
    };
}
export function cloudinaryPublicUrl(publicId) {
    const e = env();
    const cloud = e.CLOUDINARY_CLOUD_NAME;
    return `https://res.cloudinary.com/${cloud}/image/upload/${publicId.replace(/^\//, "")}`;
}
//# sourceMappingURL=cloudinary.js.map