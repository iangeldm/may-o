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
  /** La dirección pública del servidor (vuelta del inicio de sesión de los conectores). */
  PUBLIC_URL: z
    .url("PUBLIC_URL debe ser una URL.")
    .default("http://127.0.0.1:4000")
    .transform((value) => value.replace(/\/+$/, "")),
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
  // Conectores de Google y Slack (OAuth): sin ellas no se ofrecen.
  GOOGLE_MCP_CLIENT_ID: z.string().optional(),
  GOOGLE_MCP_CLIENT_SECRET: z.string().optional(),
  SLACK_MCP_CLIENT_ID: z.string().optional(),
  SLACK_MCP_CLIENT_SECRET: z.string().optional(),
  // Skills Hub: sin él, GitHub deja 60 peticiones por hora a la IP (compartida en Vercel).
  GITHUB_TOKEN: z.string().optional(),
  // Upstash Redis (REST): los límites de peticiones compartidos entre instancias.
  UPSTASH_REDIS_REST_URL: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.url("UPSTASH_REDIS_REST_URL debe ser una URL.").optional()
  ),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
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
  const parsed = Env.safeParse(withVercelDefaults(process.env))
  if (parsed.success) return parsed.data

  const problems = parsed.error.issues
    .map((issue) => `- ${issue.path.join(".")}: ${issue.message}`)
    .join("\n")
  throw new Error(`Revisa el archivo .env:\n${problems}`)
}

/**
 * En Vercel sin `PUBLIC_URL`, la URL de producción del proyecto: el valor por
 * defecto (127.0.0.1) mandaría a Google y a los conectores de vuelta a localhost.
 */
function withVercelDefaults(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const production = env.VERCEL_PROJECT_PRODUCTION_URL
  if (env.PUBLIC_URL || env.VERCEL !== "1" || !production) return env
  return { ...env, PUBLIC_URL: `https://${production}` }
}

export const ENV = readEnv()
