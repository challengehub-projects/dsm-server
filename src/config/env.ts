import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),

  // Neon (use pooled connection string)
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  // Cloudflare R2
  R2_ACCOUNT_ID: z.string().min(1, "R2_ACCOUNT_ID is required"),
  R2_ACCESS_KEY_ID: z.string().min(1, "R2_ACCESS_KEY_ID is required"),
  R2_SECRET_ACCESS_KEY: z.string().min(1, "R2_SECRET_ACCESS_KEY is required"),
  R2_BUCKET_NAME: z.string().min(1, "R2_BUCKET_NAME is required"),
  R2_PUBLIC_URL: z.string().min(1, "R2_PUBLIC_URL is required"),

  // Firebase (one of these required for push)
  FIREBASE_SERVICE_ACCOUNT_PATH: z.string().optional(),
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().optional(),
  FIREBASE_PROJECT_ID: z.string().optional(),

  JWT_SECRET: z.string().min(16).default("change-me-to-a-long-random-secret"),
  WHATSAPP_CHANNEL_URL: z.string().default("https://chat.whatsapp.com/REPLACE"),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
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
let _env: Env | null = null;
export function env(): Env {
  if (!_env) _env = loadEnv();
  return _env;
}

// Safe accessor for optional feature checks (doesn't throw if unrelated envs missing).
export function envUnsafe() {
  return process.env as Record<string, string | undefined>;
}
