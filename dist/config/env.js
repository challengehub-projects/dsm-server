import "dotenv/config";
import { z } from "zod";
const envSchema = z.object({
    PORT: z.coerce.number().default(4000),
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    CORS_ORIGIN: z.string().default("http://localhost:3000"),
    // Neon (use pooled connection string)
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
    DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(20),
    // Cloudflare R2 (S3-compatible) - primary target
    R2_ACCOUNT_ID: z.string().optional().default(""),
    R2_ACCESS_KEY_ID: z.string().optional().default(""),
    R2_SECRET_ACCESS_KEY: z.string().optional().default(""),
    R2_BUCKET_NAME: z.string().optional().default(""),
    R2_PUBLIC_URL: z.string().optional().default(""),
    // Cloudinary (alternative for now / no-card setup)
    CLOUDINARY_CLOUD_NAME: z.string().optional().default(""),
    CLOUDINARY_API_KEY: z.string().optional().default(""),
    CLOUDINARY_API_SECRET: z.string().optional().default(""),
    CLOUDINARY_FOLDER: z.string().optional().default("sensational-media"),
    // Upload provider: "cloudinary" | "r2" (defaults to cloudinary when cloudinary is configured)
    UPLOAD_PROVIDER: z.enum(["cloudinary", "r2"]).optional(),
    // Firebase (one of these required for push)
    FIREBASE_SERVICE_ACCOUNT_PATH: z.string().optional(),
    FIREBASE_SERVICE_ACCOUNT_JSON: z.string().optional(),
    FIREBASE_PROJECT_ID: z.string().optional(),
    JWT_SECRET: z.string().min(16).default("change-me-to-a-long-random-secret"),
    WHATSAPP_CHANNEL_URL: z.string().default("https://chat.whatsapp.com/REPLACE"),
    PUBLIC_SITE_URL: z.string().default("https://sensational-media-23om.vercel.app"),
});
function loadEnv() {
    const parsed = envSchema.safeParse(process.env);
    if (!parsed.success) {
        const issues = parsed.error.issues
            .map((i) => `- ${i.path.join(".")}: ${i.message}`)
            .join("\n");
        // Throw a clear error on boot; in dev you can see what's missing.
        throw new Error(`Invalid environment variables:\n${issues}`);
    }
    return parsed.data;
}
// Lazy: only validate when accessed, so tools like typecheck don't crash without env.
let _env = null;
export function env() {
    if (!_env)
        _env = loadEnv();
    return _env;
}
// Safe accessor for optional feature checks (doesn't throw if unrelated envs missing).
export function envUnsafe() {
    return process.env;
}
//# sourceMappingURL=env.js.map