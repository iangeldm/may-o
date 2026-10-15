import type { ImageModelV4, LanguageModelV4 } from "@ai-sdk/provider"
import type { ToolSet } from "ai"
import type { PermissionRule } from "./permissions/rules"
import type { PlatformId } from "./platform/types"
import type { AgentEvent } from "./protocol"
import type { ShellBackend } from "./tools/shell/backend"

/*
 * La frontera del motor: todo lo que depende de la cara (ventana, voz,
 * terminal, trabajo programado) se inyecta aquí. El motor no sabe quién lo
 * usa.
 */

export type Surface = "work" | "voice" | "tui" | "headless" | "server"
/** El sistema donde corre el motor (`detectPlatform()` de `@may-o/agent`). */
export type Platform = PlatformId

export interface AgentHost {
  surface: Surface
  platform: Platform
  /** Carpeta de trabajo (`null` = la carpeta personal). */
  workspace: string | null
  /**
   * Servidor con varias personas (`mayo serve`): ninguna ruta fuera de esta
   * carpeta, ni con permiso (salvo el spill de `dataDir`). Sin ella, el equipo
   * entero con la política de siempre.
   */
  jail?: string
  /**
   * Dónde corren sh_* (`localShell()` o `dockerShell()`); sin ella, en este
   * equipo. Con un contenedor, los comandos solo ven la carpeta montada.
   */
  shell?: ShellBackend
  /**
   * Tras fs_write / fs_edit, el formateador del proyecto (Biome, Prettier,
   * Ruff, Black, gofmt). Encendido salvo `false`; nunca con `jail` ni con la
   * consola en un contenedor (correría código del proyecto en este equipo).
   */
  format?: boolean
  /**
   * Servidores de lenguaje (TypeScript, Pyright, gopls, rust-analyzer): los
   * errores tras cada edición y la herramienta `lsp`. Encendido salvo
   * `false`; nunca con `jail` ni con la consola en un contenedor.
   */
  lsp?: boolean
  /**
   * `github` y `github_publish` con el `gh` de este equipo (su sesión). Encendido
   * si `gh` está instalado, salvo `false`; nunca con `jail` (sería la cuenta
   * de GitHub de quien corre el servidor).
   */
  github?: boolean
  /** Datos locales de esta persona: SQLite, memoria, spill, snapshots. */
  dataDir: string
  /** <userData>/AGENTS.md (instrucciones para todo), si existe. */
  globalInstructions: string | null
  /** ¿Hay una persona que pueda aprobar o responder? (cron: no). */
  interactive: boolean
  /** El modelo de la conversación, su id ("proveedor:modelo") y su ventana. */
  model: LanguageModelV4
  modelId: string
  contextWindow?: number
  /** Si el de la conversación falla, en este orden (Configuración → Asistente). */
  fallbackModels?: { model: LanguageModelV4; id: string }[]
  /** El modelo barato (compactar, repasar, elegir perfil, revisor). */
  auxModel: () => LanguageModelV4
  /**
   * El que mira imágenes locales (`vision_analyze`). Sin él, la herramienta
   * no existe: la cara decide si el de la conversación ve imágenes.
   */
  visionModel?: () => LanguageModelV4
  /** El que crea imágenes (`image_generate`); sin él, la herramienta no existe. */
  imageModel?: { model: ImageModelV4; id: string }
  /** El de los subagentes (explorar, investigar…); sin él, el de la conversación. */
  subagentModel?: { model: LanguageModelV4; id: string }
  /**
   * "proveedor:modelo" → el modelo, si la cara lo sabe llamar (el `model:` de
   * un agente propio). Sin ella, o si falla, el de los subagentes.
   */
  resolveModel?: (
    id: string
  ) => Promise<{ model: LanguageModelV4; id: string } | null>
  /** Pasos máximos por turno (Configuración → Agente); sin él, `AGENT_CONFIG.maxSteps`. */
  maxSteps?: number
  /** Herramientas de esta cara (pc_*, browser_*, web, MCP, artifact). */
  extraTools: ToolSet
  /** Herramientas del motor que esta cara esconde (en voz, las de programar). */
  hiddenTools: string[]
  /** Secciones de prompt de esta cara (artefactos, voz, escritorio, skills…). */
  extraPrompt: { stable: string[]; volatile: string[] }
  /** Reglas de permisos de la persona y del proyecto (rules.ts). */
  rules: PermissionRule[]
  /** Revisor smart de comandos en modo Auto (apagado por defecto). */
  smartReview: boolean
  /** A dónde va cada evento (UI, consola…). */
  emit: (event: AgentEvent) => void
}
