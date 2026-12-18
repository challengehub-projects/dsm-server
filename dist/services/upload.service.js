import { createPresignedUpload, makeImageKey } from "../lib/r2.js";
import { createCloudinaryUploadSignature, cloudinaryConfigured, deleteCloudinaryImage, } from "../lib/cloudinary.js";
import { ApiError } from "../lib/http.js";
import { env } from "../config/env.js";
const ALLOWED = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/avif",
]);
function pickProvider() {
    const e = env();
    if (e.UPLOAD_PROVIDER === "r2")
        return "r2";
    if (e.UPLOAD_PROVIDER === "cloudinary")
        return "cloudinary";
    // default: prefer cloudinary when configured, else r2
    if (cloudinaryConfigured())
        return "cloudinary";
    return "r2";
}
export async function createImageUpload(input) {
    const contentType = input.contentType.toLowerCase().trim();
    if (!ALLOWED.has(contentType)) {
        throw new ApiError(400, `Unsupported content type: ${contentType}`);
    }
    const provider = pickProvider();
    if (provider === "cloudinary") {
        if (!cloudinaryConfigured()) {
            throw new ApiError(500, "Cloudinary is not configured");
        }
        const sig = createCloudinaryUploadSignature({ folder: undefined });
        return {
            ...sig,
            // client should POST multipart/form-data to uploadUrl with fields: api_key, timestamp, folder, signature, file
            // and then use returned secure_url as image URL.
        };
    }
    // R2 presigned PUT
    const e = env();
    if (!e.R2_BUCKET_NAME || !e.R2_PUBLIC_URL || !e.R2_ACCOUNT_ID) {
        throw new ApiError(500, "R2 is not configured");
    }
    const key = makeImageKey(input.filename || "image");
    const signed = await createPresignedUpload({ key, contentType });
    return { provider: "r2", ...signed };
}
export async function deleteImage(url) {
    return deleteCloudinaryImage(url);
}
//# sourceMappingURL=upload.service.js.map