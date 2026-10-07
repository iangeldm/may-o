import type { CommandRisk } from "./command-policy"
import type { ResolvedPath } from "./path-policy"

/*
 * La tabla única de permisos del agente (AGENTS.md la copia). Lo peligroso
 * pregunta siempre, también en modo Auto y aunque se haya dicho "Sí, siempre".
 *
 *   leer (no sensible)              no pregunta
 *   leer algo sensible              pregunta
 *   crear/escribir/mover dentro     no pregunta
 *   crear algo nuevo en Escritorio,
 *   Documentos, Descargas…          no pregunta
 *   … fuera de la carpeta           pregunta
 *   borrar (a la Papelera)          pregunta
 *   comando que solo lee            no pregunta
 *   comando normal                  pregunta en Manual (sin "Sí, siempre")
 *   comando peligroso / matar       pregunta
 */

export type PermissionMode = "manual" | "auto"

export type WorkAction =
  | { kind: "read"; target: ResolvedPath }
  | { kind: "write"; targets: ResolvedPath[] }
  /** Algo que no existía (carpeta o archivo nuevo). */
  | { kind: "create"; target: ResolvedPath }
  | { kind: "delete"; target: ResolvedPath }
  | { kind: "command"; risk: CommandRisk; cwd: ResolvedPath }
  | { kind: "kill" }

export interface ApprovalContext {
  mode: PermissionMode
  /** La persona ya dijo "Sí, siempre" a esta herramienta. */
  allowed: boolean
}

export function needsApproval(
  action: WorkAction,
  { mode, allowed }: ApprovalContext
): boolean {
  switch (action.kind) {
    case "read":
      return action.target.sensitive
    case "write":
      return action.targets.some((target) => !target.inside || target.sensitive)
    case "create":
      return (
        action.target.sensitive ||
        (!action.target.inside && !action.target.userFolder)
      )
    case "delete":
    case "kill":
      return true
    case "command":
      if (action.risk === "dangerous") return true
      // Un comando que corre fuera de la carpeta tampoco va solo.
      if (!action.cwd.inside) return action.risk !== "readOnly"
      if (action.risk === "readOnly") return false
      return mode === "manual" && !allowed
  }
}

/** Por qué pregunta (la tarjeta de permiso y la voz lo dicen). */
export function approvalReason(action: WorkAction): string | null {
  switch (action.kind) {
    case "read":
      return action.target.sensitive ? "Archivo con datos sensibles" : null
    case "write":
      return action.targets.some((target) => target.sensitive)
        ? "Archivo con datos sensibles"
        : action.targets.some((target) => !target.inside)
          ? "Fuera de la carpeta de trabajo"
          : null
    case "create":
      return action.target.sensitive
        ? "Archivo con datos sensibles"
        : !action.target.inside && !action.target.userFolder
          ? "Fuera de la carpeta de trabajo"
          : null
    case "delete":
      return "Va a la Papelera"
    case "kill":
      return "Cierra un programa"
    case "command":
      return action.risk === "dangerous"
        ? "Comando que borra o cambia el sistema"
        : !action.cwd.inside
          ? "Fuera de la carpeta de trabajo"
          : "Ejecuta un comando"
  }
}
