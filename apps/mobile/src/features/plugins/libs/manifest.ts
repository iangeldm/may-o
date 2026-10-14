// Copiado de may-o/src/features/plugins/libs/manifest.ts (scripts/sync-shared.mjs). No editar aquí.
import { parse as parseYaml } from "yaml"
import { z } from "zod"
import { SITE } from "@/config/site"
import { COMMAND_PATTERN } from "@/libs/commands"
import { HEADER_NAME } from "@/libs/mcp/types"
import { SKILL_FILE_PATTERN } from "@/libs/skill-lint"
import { CATEGORIES, ICON_NAMES } from "./catalog"

/*
 * El manifiesto de un plugin: la única fuente de verdad de lo que trae. No
 * ejecuta código: solo declara skills y servidores MCP remotos.
 */

// Mensajes de validación en español.
z.config(z.locales.es())

const SEMVER = /^\d+\.\d+\.\d+$/
const SKILL = SITE.limits.skills
const PLUGIN = SITE.limits.plugins
const SLUG = new RegExp(`^[a-z0-9-]{3,${PLUGIN.slugLength}}$`)

// Un archivo de apoyo: guía, plantilla o ejemplo que la IA lee cuando lo necesita.
const skillFileSchema = z.object({
  path: z
    .string()
    .trim()
    .regex(
      SKILL_FILE_PATTERN,
      "usa references/, templates/ o examples/, minúsculas y .md, .txt, .csv, .json o .yaml"
    ),
  content: z.string().trim().min(1).max(SKILL.fileLength)
})

const skillSchema = z.object({
  name: z.string().trim().min(2).max(SKILL.nameLength),
  description: z.string().trim().max(SKILL.descriptionLength).default(""),
  command: z
    .string()
    .trim()
    .regex(COMMAND_PATTERN, "de 2 a 24 minúsculas, números o guiones")
    .optional(),
  instructions: z.string().trim().min(10).max(SKILL.instructionsLength),
  files: z
    .array(skillFileSchema)
    .max(SKILL.maxFiles)
    .default([])
    .refine(
      (files) => new Set(files.map((file) => file.path)).size === files.length,
      "dos archivos tienen la misma ruta"
    )
})

const mcpSchema = z
  .object({
    name: z.string().trim().min(2).max(PLUGIN.serverNameLength),
    url: z.url({
      protocol: /^https$/,
      error: "debe ser una dirección https://"
    }),
    auth: z.enum(["none", "bearer", "header", "oauth"]).default("none"),
    headerName: z.string().regex(HEADER_NAME).optional(),
    secretLabel: z.string().trim().max(PLUGIN.secretLabelLength).optional(),
    secretUrl: z.url().optional()
  })
  .refine((server) => server.auth !== "header" || server.headerName, {
    message: "con auth: header hace falta headerName",
    path: ["headerName"]
  })

export const manifestSchema = z
  .object({
    name: z.string().trim().min(2).max(PLUGIN.nameLength),
    slug: z
      .string()
      .regex(SLUG, `de 3 a ${PLUGIN.slugLength} minúsculas, números o guiones`),
    // YAML lee "1.0" o "1" como número: se pasa a texto para dar el error útil.
    version: z.preprocess(
      (value) => (typeof value === "number" ? String(value) : value),
      z.string().regex(SEMVER, "usa el formato 1.0.0")
    ),
    description: z.string().trim().min(10).max(PLUGIN.descriptionLength),
    category: z.enum(CATEGORIES.map((category) => category.id)),
    icon: z.enum(ICON_NAMES).default("sparkles"),
    homepage: z.url().optional(),
    skills: z.array(skillSchema).max(10).default([]),
    mcp: z.array(mcpSchema).max(5).default([])
  })
  .refine((plugin) => plugin.skills.length + plugin.mcp.length > 0, {
    message: "el plugin debe traer al menos una skill o un servidor MCP",
    path: ["skills"]
  })
  .refine(
    (plugin) => {
      const commands = plugin.skills.flatMap((skill) =>
        skill.command ? [skill.command] : []
      )
      return new Set(commands).size === commands.length
    },
    { message: "dos skills tienen el mismo comando", path: ["skills"] }
  )

export type Manifest = z.infer<typeof manifestSchema>

/** El texto del manifiesto (YAML, o JSON si empieza con "{") como datos. */
export function readManifestText(
  text: string
): { data: unknown } | { error: string } {
  try {
    const data = text.trim().startsWith("{")
      ? JSON.parse(text)
      : parseYaml(text)
    return { data }
  } catch (error) {
    const reason = error instanceof Error ? error.message.split("\n")[0] : ""
    return { error: `No se pudo leer el formato: ${reason}` }
  }
}

/**
 * Devuelve el manifiesto o los errores en español con su ruta
 * ("skills[0].name").
 */
export function parseManifest(
  text: string
): { manifest: Manifest } | { errors: string[] } {
  if (!text.trim()) return { errors: ["El manifiesto está vacío."] }

  const read = readManifestText(text)
  if ("error" in read) return { errors: [read.error] }

  const result = manifestSchema.safeParse(read.data)
  if (result.success) return { manifest: result.data }

  return {
    errors: result.error.issues.map((issue) => {
      const path = formatPath(issue.path)
      return path ? `${path}: ${issue.message}` : issue.message
    })
  }
}

/** ["skills", 0, "name"] → "skills[0].name". */
function formatPath(path: PropertyKey[]): string {
  return path
    .map((part, index) =>
      typeof part === "number"
        ? `[${part}]`
        : `${index ? "." : ""}${String(part)}`
    )
    .join("")
}
