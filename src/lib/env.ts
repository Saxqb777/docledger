/**
 * Centralized, validated environment access.
 *
 * Secrets are read from process.env — NEVER hardcoded. Importing this module
 * validates required vars at boot so misconfiguration fails fast and loud
 * instead of surfacing as a confusing runtime error mid-extraction.
 */
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().url(),
  ANTHROPIC_API_KEY: z.string().min(1),
  EXTRACTION_MODEL: z.string().default("claude-haiku-4-5"),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be >= 32 chars"),
  STORAGE_PROVIDER: z.enum(["local", "s3"]).default("local"),
  STORAGE_LOCAL_PATH: z.string().default("./uploads"),
  MAX_FILE_SIZE_MB: z.coerce.number().positive().default(20),
  MAX_PDF_PAGES: z.coerce.number().int().positive().default(15),
  USD_TO_AED: z.coerce.number().positive().default(3.6725),
  EXTRACTION_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
});

// During `next build` env vars may be absent; allow a lenient parse there and
// only hard-fail at request time. We detect build via NEXT_PHASE.
const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";

function load() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    if (isBuildPhase) {
      // Return a permissive shape during build; real validation happens at runtime.
      return schema.parse({
        ...process.env,
        DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://build:build@localhost:5432/build",
        ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY ?? "build-placeholder",
        SESSION_SECRET: process.env.SESSION_SECRET ?? "build-placeholder-secret-build-placeholder",
      });
    }
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return parsed.data;
}

export const env = load();

export const MAX_FILE_SIZE_BYTES = env.MAX_FILE_SIZE_MB * 1024 * 1024;
