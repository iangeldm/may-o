import { parse as parseYaml } from "yaml"
import { z } from "zod"
import { SITE } from "@/config/site"
import { COMMAND_PATTERN } from "@/libs/commands"
import { CATEGORIES, ICON_NAMES } from "./catalog"

/*
 * El manifiesto de un plugin: la única fuente de verdad de lo que trae.
 * Se escribe en YAML o JSON (o con el formulario del editor, que lo genera);
 * un plugin no ejecuta código, solo declara skills (instrucciones) y
 * servidores MCP remotos. Lo usan el editor (validación en vivo), la action
 * que lo guarda y la que lo instala.
 */

// Mensajes de validación en español.
z.config(z.locales.es())

const SLUG = /^[a-z0-9-]{3,40}$/
const SEMVER = /^\d+\.\d+\.\d+$/
const SKILL = SITE.limits.skills

const skillSchema = z.object({
  name: z.string().trim().min(2).max(SKILL.nameLength),
  description: z.string().trim().max(SKILL.descriptionLength).default(""),
  command: z
    .string()
    .trim()
    .regex(COMMAND_PATTERN, "de 2 a 24 minúsculas, números o guiones")
    .optional(),
  instructions: z.string().trim().min(10).max(SKILL.instructionsLength)
})

const mcpSchema = z
  .object({
    name: z.string().trim().min(2).max(40),
    url: z.url({
      protocol: /^https$/,
      error: "debe ser una dirección https://"
    }),
    auth: z.enum(["none", "bearer", "header"]).default("none"),
    headerName: z
      .string()
      .regex(/^[A-Za-z0-9-]{1,64}$/)
      .optional(),
    secretLabel: z.string().trim().max(60).optional(),
    secretUrl: z.url().optional()
  })
  .refine((server) => server.auth !== "header" || server.headerName, {
    message: "con auth: header hace falta headerName",
    path: ["headerName"]
  })

export const manifestSchema = z
  .object({
    name: z.string().trim().min(2).max(40),
    slug: z.string().regex(SLUG, "de 3 a 40 minúsculas, números o guiones"),
    // YAML lee "1.0" o "1" como número: se pasa a texto para dar el error útil.
    version: z.preprocess(
      (value) => (typeof value === "number" ? String(value) : value),
      z.string().regex(SEMVER, "usa el formato 1.0.0")
    ),
    description: z.string().trim().min(10).max(300),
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

/**
 * Lee y valida un manifiesto escrito en YAML o JSON. Devuelve el manifiesto
 * o la lista de errores en español, cada uno con su ruta ("skills[0].name").
 */
export function parseManifest(
  text: string
): { manifest: Manifest } | { errors: string[] } {
  if (!text.trim()) return { errors: ["El manifiesto está vacío."] }

  let data: unknown
  try {
    data = text.trim().startsWith("{") ? JSON.parse(text) : parseYaml(text)
  } catch (error) {
    const reason = error instanceof Error ? error.message.split("\n")[0] : ""
    return { errors: [`No se pudo leer el formato: ${reason}`] }
  }

  const result = manifestSchema.safeParse(data)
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

/** El manifiesto con que abre el editor de publicación. */
export const MANIFEST_TEMPLATE = `# Tu plugin para May-O. Un plugin no ejecuta código: trae skills
# (instrucciones) y, si quieres, servidores MCP remotos.
name: Mi plugin
slug: mi-plugin
version: 1.0.0
description: Qué hace tu plugin, en una o dos frases.
category: productividad
icon: sparkles

skills:
  - name: Mi skill
    command: mi-skill
    description: Cuándo debe usarla la IA.
    instructions: |
      Qué debe hacer la IA, paso a paso, y cómo responder.

# mcp:
#   - name: Mi servidor
#     url: https://ejemplo.com/mcp
#     auth: bearer          # none | bearer | header
#     secretLabel: Clave de Mi servidor
#     secretUrl: https://ejemplo.com/claves
`
