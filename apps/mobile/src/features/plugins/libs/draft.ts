// Copiado de may-o/src/features/plugins/libs/draft.ts (scripts/sync-shared.mjs). No editar aquí.
import { stringify } from "yaml"
import { usesKey } from "@/libs/mcp/types"
import type { IconName } from "./catalog"
import { type Manifest, readManifestText } from "./manifest"

/*
 * El borrador del formulario del editor, convertible a YAML y de vuelta. Todo
 * es texto; la validación la hace `parseManifest` sobre el YAML.
 */

export interface DraftSkill {
  /** Solo para React (la lista se reordena y se borra). */
  key: string
  name: string
  command: string
  description: string
  instructions: string
  /** Guías, plantillas y ejemplos que la IA lee cuando el proceso lo pide. */
  files: DraftSkillFile[]
}

export interface DraftSkillFile {
  key: string
  /** "references/criterios.md" */
  path: string
  content: string
}

export interface DraftServer {
  key: string
  name: string
  url: string
  auth: "none" | "bearer" | "header" | "oauth"
  headerName: string
  /** Cómo se pide la clave a quien lo instale. */
  secretLabel: string
  secretUrl: string
  /** La clave del autor para usarlo en su cuenta. Nunca va al manifiesto. */
  secret: string
}

export interface PluginDraft {
  name: string
  slug: string
  version: string
  description: string
  category: string
  icon: IconName
  homepage: string
  skills: DraftSkill[]
  mcp: DraftServer[]
}

export function emptySkill(): DraftSkill {
  return {
    key: newKey(),
    name: "",
    command: "",
    description: "",
    instructions: "",
    files: []
  }
}

export function emptySkillFile(): DraftSkillFile {
  return { key: newKey(), path: "references/", content: "" }
}

export function emptyServer(): DraftServer {
  return {
    key: newKey(),
    name: "",
    url: "",
    auth: "none",
    headerName: "",
    secretLabel: "",
    secretUrl: "",
    secret: ""
  }
}

/** Un plugin nuevo: una skill vacía para empezar. */
export function emptyDraft(): PluginDraft {
  return {
    name: "",
    slug: "",
    version: "1.0.0",
    description: "",
    category: "productividad",
    icon: "sparkles",
    homepage: "",
    skills: [emptySkill()],
    mcp: []
  }
}

/** El manifiesto como objeto, sin los campos opcionales vacíos ni las claves. */
function draftToManifest(draft: PluginDraft): Record<string, unknown> {
  return compact({
    name: draft.name,
    slug: draft.slug,
    version: draft.version,
    description: draft.description,
    category: draft.category,
    icon: draft.icon,
    homepage: draft.homepage,
    skills: draft.skills.map((skill) =>
      compact({
        name: skill.name,
        command: skill.command,
        description: skill.description,
        instructions: skill.instructions,
        files: skill.files.map((file) => ({
          path: file.path,
          content: file.content
        }))
      })
    ),
    mcp: draft.mcp.map((server) =>
      compact({
        name: server.name,
        url: server.url,
        auth: server.auth,
        headerName: server.auth === "header" ? server.headerName : "",
        secretLabel: usesKey(server.auth) ? server.secretLabel : "",
        secretUrl: usesKey(server.auth) ? server.secretUrl : ""
      })
    )
  })
}

/** El borrador en YAML (lo que muestra la pestaña "Código"). */
export function draftToYaml(draft: PluginDraft): string {
  return stringify(draftToManifest(draft), { lineWidth: 0 })
}

/**
 * YAML o JSON → borrador, conservando las claves privadas de `previous`.
 * Devuelve el error si no se lee.
 */
export function yamlToDraft(
  text: string,
  previous: PluginDraft
): { draft: PluginDraft } | { error: string } {
  const read = readManifestText(text)
  if ("error" in read) return read
  const { data } = read
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { error: "El manifiesto debe ser un objeto (clave: valor)." }
  }

  const value = data as Record<string, unknown>
  const secrets = new Map(
    previous.mcp.map((server) => [server.name, server.secret])
  )

  return {
    draft: {
      name: asText(value.name),
      slug: asText(value.slug),
      version: asText(value.version) || "1.0.0",
      description: asText(value.description),
      category: asText(value.category),
      icon: (asText(value.icon) || "sparkles") as IconName,
      homepage: asText(value.homepage),
      skills: list(value.skills).map((skill) => ({
        key: newKey(),
        name: asText(skill.name),
        command: asText(skill.command),
        description: asText(skill.description),
        instructions: asText(skill.instructions),
        files: list(skill.files).map((file) => ({
          key: newKey(),
          path: asText(file.path),
          content: asText(file.content)
        }))
      })),
      mcp: list(value.mcp).map((server) => {
        const name = asText(server.name)
        return {
          key: newKey(),
          name,
          url: asText(server.url),
          auth: authOf(server.auth),
          headerName: asText(server.headerName),
          secretLabel: asText(server.secretLabel),
          secretUrl: asText(server.secretUrl),
          secret: secrets.get(name) ?? ""
        }
      })
    }
  }
}

export function manifestToDraft(manifest: Manifest): PluginDraft {
  return {
    name: manifest.name,
    slug: manifest.slug,
    version: manifest.version,
    description: manifest.description,
    category: manifest.category,
    icon: manifest.icon,
    homepage: manifest.homepage ?? "",
    skills: manifest.skills.map((skill) => ({
      key: newKey(),
      name: skill.name,
      command: skill.command ?? "",
      description: skill.description,
      instructions: skill.instructions,
      files: skill.files.map((file) => ({ key: newKey(), ...file }))
    })),
    mcp: manifest.mcp.map((server) => ({
      key: newKey(),
      name: server.name,
      url: server.url,
      auth: server.auth,
      headerName: server.headerName ?? "",
      secretLabel: server.secretLabel ?? "",
      secretUrl: server.secretUrl ?? "",
      secret: ""
    }))
  }
}

/** "Mi Plugin: Pro" → "mi-plugin-pro" (para proponer el slug). */
export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
}

/** Quita los campos vacíos (texto vacío o listas vacías) de un objeto. */
function compact(value: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) =>
      Array.isArray(item) ? item.length > 0 : item !== "" && item !== undefined
    )
  )
}

function asText(value: unknown): string {
  if (typeof value === "string") return value
  if (typeof value === "number") return String(value)
  return ""
}

function list(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter(
        (item): item is Record<string, unknown> =>
          !!item && typeof item === "object"
      )
    : []
}

function authOf(value: unknown): DraftServer["auth"] {
  const known = ["bearer", "header", "oauth"] as const
  return known.find((auth) => auth === value) ?? "none"
}

function newKey(): string {
  return Math.random().toString(36).slice(2, 10)
}
