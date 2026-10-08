import { z } from "zod"

/*
 * Las variables de entorno, revisadas al arrancar: si falta una o está mal,
 * el servidor no arranca y dice cuál. Nadie lee `process.env` fuera de aquí.
 */

const booleanText = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true")

const Env = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  SUPABASE_URL: z.url("SUPABASE_URL debe ser una URL."),
  SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(1, "Falta SUPABASE_PUBLISHABLE_KEY."),
  ALLOWED_ORIGINS: z
    .string()
    .default("")
    .transform((value) =>
      value
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
    ),
  ENABLE_LOCAL_MODELS: booleanText,
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  LOG_LEVEL: z
    .enum(["trace", "debug", "info", "warn", "error", "fatal", "silent"])
    .default("info"),
  // Vercel la pone sola ("1"): ahí no se escucha un puerto, se exporta la app.
  VERCEL: z
    .string()
    .optional()
    .transform((value) => value === "1")
})

export type ServerEnv = z.infer<typeof Env>

function readEnv(): ServerEnv {
  const parsed = Env.safeParse(process.env)
  if (parsed.success) return parsed.data

  const problems = parsed.error.issues
    .map((issue) => `- ${issue.path.join(".")}: ${issue.message}`)
    .join("\n")
  throw new Error(`Revisa el archivo .env:\n${problems}`)
}

export const ENV = readEnv()
