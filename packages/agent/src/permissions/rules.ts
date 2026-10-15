// Modelo de reglas adaptado de opencode (MIT, © 2025 opencode): packages/opencode/src/permission/index.ts
import { z } from "zod"

/*
 * Reglas de permisos por patrón: `{ permiso, patrón, acción }`. Se juntan en
 * capas (perfil → persona → proyecto → sesión → "Sí, siempre") y gana la
 * ÚLTIMA que coincide. Sin regla, decide la tabla base (approval.ts).
 *
 *   mayo.config.json
 *   { "permission": {
 *       "bash": { "*": "ask", "git status*": "allow", "rm *": "deny" },
 *       "edit": { "*": "allow", "*.env*": "ask" },
 *       "web_fetch": "allow" } }
 */

export type RuleAction = "allow" | "ask" | "deny"

export interface PermissionRule {
  /** Herramienta o grupo (`bash`, `edit`, `read`, `fs_delete`, `gmail__send`…). */
  permission: string
  /** Lo que se compara: el comando, la ruta o `*`. */
  pattern: string
  action: RuleAction
}

const action = z.enum(["allow", "ask", "deny"])

export const permissionConfigSchema = z.record(
  z.string().max(100),
  z.union([action, z.record(z.string().max(500), action)])
)

export type PermissionConfig = z.infer<typeof permissionConfigSchema>

/** Grupos que la persona escribe → herramientas reales. */
const GROUPS: Record<string, string[]> = {
  bash: ["sh_run", "sh_start"],
  shell: ["sh_run", "sh_start"],
  edit: ["fs_edit", "fs_multi_edit", "fs_write", "apply_patch"],
  write: [
    "fs_write",
    "fs_mkdir",
    "fs_copy",
    "fs_move",
    "apply_patch",
    "image_generate"
  ],
  read: [
    "fs_read",
    "fs_list",
    "fs_find",
    "fs_grep",
    "fs_info",
    "lsp",
    "vision_analyze"
  ],
  delete: ["fs_delete"]
}

/** Una configuración (`"permission"` de mayo.config.json o ajustes) → reglas. */
export function rulesFromConfig(config: unknown): PermissionRule[] {
  const parsed = permissionConfigSchema.safeParse(config)
  if (!parsed.success) return []
  return Object.entries(parsed.data).flatMap(([permission, value]) =>
    typeof value === "string"
      ? [{ permission, pattern: "*", action: value }]
      : Object.entries(value).map(([pattern, choice]) => ({
          permission,
          pattern,
          action: choice
        }))
  )
}

/** La acción de la última regla que coincide (o `null` si ninguna). */
export function evaluate(
  tool: string,
  subject: string,
  rules: PermissionRule[]
): RuleAction | null {
  let result: RuleAction | null = null
  for (const rule of rules) {
    if (!appliesTo(rule.permission, tool)) continue
    if (!wildcard(rule.pattern, subject)) continue
    result = rule.action
  }
  return result
}

/** Una herramienta con `"*": "deny"` ni se le muestra al modelo. */
export function isHidden(tool: string, rules: PermissionRule[]): boolean {
  let hidden = false
  for (const rule of rules) {
    if (!appliesTo(rule.permission, tool) || rule.pattern !== "*") continue
    hidden = rule.action === "deny"
  }
  return hidden
}

function appliesTo(permission: string, tool: string) {
  const name = permission.toLowerCase()
  if (name === "*" || name === tool.toLowerCase()) return true
  if (GROUPS[name]?.includes(tool)) return true
  return name.endsWith("*") && tool.toLowerCase().startsWith(name.slice(0, -1))
}

/** `*` = cualquier cosa; sin distinguir mayúsculas ni el tipo de barra. */
export function wildcard(pattern: string, subject: string): boolean {
  const normalize = (text: string) => text.replaceAll("\\", "/").toLowerCase()
  const regex = normalize(pattern)
    .split("*")
    .map((piece) => piece.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*")
  return new RegExp(`^${regex}$`, "s").test(normalize(subject).trim())
}
