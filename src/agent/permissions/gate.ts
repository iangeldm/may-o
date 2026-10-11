import { type WorkAction, needsApproval } from "./approval"
import { hardlineReason, isHardlinePath } from "./hardline"
import { type PermissionRule, type RuleAction, evaluate } from "./rules"

/*
 * La decisión final de un permiso, en orden:
 *
 *   1. Lista hardline → se niega siempre.
 *   2. Tabla base (approval.ts) → pregunta o no.
 *   3. Reglas por patrón (persona, proyecto, sesión, "Sí, siempre"): la última
 *      que coincide manda, pero nunca quitan la pregunta a lo peligroso ni a
 *      borrar (eso solo lo puede volver "deny").
 *   4. Turno contaminado (entró contenido de afuera): escribir o ejecutar que
 *      iba solo ahora pregunta.
 *   5. Sin nadie presente (trabajos programados): lo que preguntaría se niega.
 */

export interface GateContext {
  rules: PermissionRule[]
  mode: "manual" | "auto"
  /** ¿Hay una persona que pueda responder? */
  interactive: boolean
  /** ¿Entró contenido externo en este turno (web, correo, MCP)? */
  tainted: () => boolean
}

export interface Decision {
  action: RuleAction
  /** Por qué se niega (para el modelo y la persona). */
  reason?: string
}

export function decide(
  tool: string,
  action: WorkAction,
  subject: string,
  context: GateContext
): Decision {
  const hard = hardlineFor(action, subject)
  if (hard) return { action: "deny", reason: `Nunca hago esto: ${hard}.` }

  const base: RuleAction = needsApproval(action, {
    mode: context.mode,
    allowed: false
  })
    ? "ask"
    : "allow"
  const ruled = evaluate(tool, subject, context.rules)
  let result: RuleAction = base
  if (ruled === "deny") {
    return {
      action: "deny",
      reason: "Una regla de permisos de la persona lo prohíbe."
    }
  }
  if (ruled && !isProtected(action)) result = ruled

  if (result === "allow" && context.tainted() && changesThings(action)) {
    result = "ask"
  }
  if (result === "ask" && !context.interactive) {
    return {
      action: "deny",
      reason:
        "No hay nadie presente para aprobarlo. Busca otra forma que no necesite permiso o deja anotado qué falta."
    }
  }
  return { action: result }
}

/** Lo que las reglas no pueden dejar pasar sin preguntar. */
function isProtected(action: WorkAction) {
  return (
    action.kind === "delete" ||
    action.kind === "kill" ||
    (action.kind === "command" && action.risk === "dangerous")
  )
}

function changesThings(action: WorkAction) {
  return (
    action.kind === "write" ||
    action.kind === "create" ||
    (action.kind === "command" && action.risk !== "readOnly")
  )
}

function hardlineFor(action: WorkAction, subject: string) {
  if (action.kind === "command") return hardlineReason(subject)
  if (action.kind === "write" || action.kind === "create") {
    const targets = action.kind === "write" ? action.targets : [action.target]
    if (targets.some((target) => isHardlinePath(target.path))) {
      return "cambiar llaves SSH o los datos de May-O"
    }
  }
  return null
}
