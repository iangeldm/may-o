"use client"

import { useState } from "react"
import {
  type DynamicToolUIPart,
  type ToolUIPart,
  getToolOrDynamicToolName
} from "ai"
import {
  BookOpenIcon,
  BotIcon,
  BrainIcon,
  CalendarClockIcon,
  ClockIcon,
  GlobeIcon,
  ListChecksIcon,
  LoaderCircleIcon,
  type LucideIcon,
  MapIcon,
  MessageCircleQuestionIcon,
  PlugIcon,
  SearchIcon,
  ShieldQuestionIcon,
  TerminalIcon,
  WrenchIcon
} from "lucide-react"
import {
  WorkDetail,
  canAllowAlways,
  describeWorkTool,
  hasWorkDetail,
  isWorkTool,
  workApprovalHint
} from "@/features/work"
import { allowWorkRule } from "@/features/work/actions/allow-work-rule"
import { allowTool } from "../actions/allow-tool"
import { isConnectorTool, toolLabel } from "../libs/tool-names"

type ToolPart = ToolUIPart | DynamicToolUIPart

interface ToolCallInfo {
  Icon: LucideIcon
  /** Lo que hizo, en pasado: "Cargó la skill «Corregir»". */
  label: string
  /** Lo que está haciendo: "Cargando la skill «Corregir»…". */
  runningLabel: string
  status: "running" | "done" | "failed" | "denied"
}

/** Una llamada a una herramienta, contada como la contaría una persona. */
export function describeToolCall(part: ToolPart): ToolCallInfo {
  const name = getToolOrDynamicToolName(part)
  const input = (part.input ?? {}) as Record<string, unknown>
  const text = (key: string) =>
    typeof input[key] === "string" ? (input[key] as string).trim() : ""
  const status = callStatus(part)

  // Los pasos del agente del PC tienen sus propias frases.
  const work = describeWorkTool(name, input)
  if (work) {
    return {
      Icon: TerminalIcon,
      label: work.label,
      runningLabel: work.runningLabel,
      status
    }
  }

  switch (name) {
    case "load_skill": {
      const skill = text("name") ? `la skill «${text("name")}»` : "una skill"
      return {
        Icon: BookOpenIcon,
        label: `Cargó ${skill}`,
        runningLabel: `Cargando ${skill}…`,
        status
      }
    }
    case "read_skill_file": {
      const file = text("path") || "una guía"
      return {
        Icon: BookOpenIcon,
        label: `Leyó ${file}`,
        runningLabel: `Leyendo ${file}…`,
        status
      }
    }
    // Un paso de una conversación de Work compartida: ya viene contado.
    case "shared_step":
      return {
        Icon: WrenchIcon,
        label: text("label") || "Hizo un paso",
        runningLabel: text("label") || "Haciendo un paso…",
        status
      }
    case "read_url": {
      const page = hostOf(text("url")) || "una página"
      return {
        Icon: GlobeIcon,
        label: `Leyó ${page}`,
        runningLabel: `Leyendo ${page}…`,
        status
      }
    }
    case "search_documents": {
      const query = text("query") ? ` «${text("query")}»` : ""
      return {
        Icon: SearchIcon,
        label: `Buscó${query} en los documentos`,
        runningLabel: `Buscando${query} en los documentos…`,
        status
      }
    }
    case "remember":
      return {
        Icon: BrainIcon,
        label: "Guardó un dato en la memoria",
        runningLabel: "Guardando en la memoria…",
        status
      }
    case "current_datetime":
      return {
        Icon: ClockIcon,
        label: "Consultó la fecha y la hora",
        runningLabel: "Consultando la fecha y la hora…",
        status
      }
    case "memory":
      return {
        Icon: BrainIcon,
        label: "Actualizó su memoria",
        runningLabel: "Guardando en la memoria…",
        status
      }
    case "session_search": {
      const query = text("query") ? ` «${text("query")}»` : ""
      return {
        Icon: SearchIcon,
        label: `Buscó${query} en conversaciones pasadas`,
        runningLabel: `Buscando${query} en conversaciones pasadas…`,
        status
      }
    }
    case "todo":
      return {
        Icon: ListChecksIcon,
        label: "Actualizó la lista de tareas",
        runningLabel: "Actualizando la lista de tareas…",
        status
      }
    case "task": {
      const what = text("description") || "un encargo"
      return {
        Icon: BotIcon,
        label: `Un subagente terminó: ${what}`,
        runningLabel: `Un subagente trabaja: ${what}…`,
        status
      }
    }
    case "plan_exit":
      return {
        Icon: MapIcon,
        label: "Presentó el plan",
        runningLabel: "Presentando el plan…",
        status
      }
    case "clarify":
      return {
        Icon: MessageCircleQuestionIcon,
        label: "Te hizo una pregunta",
        runningLabel: "Esperando tu respuesta…",
        status
      }
    case "skill_manage": {
      const skill = text("name") ? `la skill «${text("name")}»` : "una skill"
      return {
        Icon: WrenchIcon,
        label: `Guardó ${skill}`,
        runningLabel: `Guardando ${skill}…`,
        status
      }
    }
    case "job_manage":
      return {
        Icon: CalendarClockIcon,
        label: "Manejó los trabajos programados",
        runningLabel: "Programando…",
        status
      }
    case "tool_search":
    case "tool_describe":
      return {
        Icon: PlugIcon,
        label: "Buscó entre los conectores",
        runningLabel: "Buscando entre los conectores…",
        status
      }
    case "invalid":
      return {
        Icon: WrenchIcon,
        label: "Corrigió una llamada mal hecha",
        runningLabel: "Corrigiendo una llamada…",
        status
      }
    default: {
      const tool = toolLabel(name)
      return {
        Icon: PlugIcon,
        label: `Usó ${tool}`,
        runningLabel: `Usando ${tool}…`,
        status
      }
    }
  }
}

/**
 * El paso de una herramienta dentro del hilo: qué hizo y, si falló, por qué.
 * Solo las de conectores (MCP) tienen detalles: lo que envió y lo que recibió.
 */
export function ToolStep({ part }: { part: ToolPart }) {
  const [open, setOpen] = useState(false)
  const info = describeToolCall(part)
  const name = getToolOrDynamicToolName(part)
  const isConnector = isConnectorTool(name)
  const isWork = isWorkTool(name)
  const fact =
    name === "remember" ? (part.input as { fact?: string })?.fact : ""

  return (
    <div className="flex flex-col gap-1">
      <p className="flex items-center gap-2">
        <span
          className={
            info.status === "running"
              ? "text-foreground"
              : "text-muted-foreground"
          }
        >
          {info.status === "running" ? info.runningLabel : info.label}
        </span>
        {info.status === "running" && (
          <LoaderCircleIcon className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
        )}
        {(isConnector || isWork) && info.status !== "running" && (
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            {open ? "Ocultar detalles" : "Ver detalles"}
          </button>
        )}
      </p>

      {fact && <p className="text-xs text-muted-foreground">«{fact}»</p>}
      {info.status === "denied" && (
        <p className="text-xs text-muted-foreground">No la permitiste.</p>
      )}
      {part.state === "output-error" && (
        <p className="text-xs text-destructive">{part.errorText}</p>
      )}

      {open && isWork && (
        <div className="mt-1">
          <WorkDetail
            name={name}
            input={(part.input ?? {}) as Record<string, unknown>}
            output={part.state === "output-available" ? part.output : undefined}
          />
        </div>
      )}
      {open && !isWork && (
        <div className="mt-1 flex flex-col gap-3 rounded-lg bg-sidebar p-3">
          <Fields
            title="Envió"
            value={part.input}
          />
          {part.state === "output-available" && (
            <Fields
              title="Recibió"
              value={part.output}
            />
          )}
        </div>
      )}
    </div>
  )
}

/** Si pide permiso: "No", "Sí, siempre" (se recuerda) y "Sí". */
export function ToolCall({
  part,
  onApproval
}: {
  part: ToolPart
  onApproval?: (approvalId: string, approved: boolean, reason?: string) => void
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  // "No" puede llevar una corrección que le llega al modelo ("no, usa pnpm").
  const [correcting, setCorrecting] = useState(false)
  const [reason, setReason] = useState("")
  if (part.state !== "approval-requested") return null

  const name = getToolOrDynamicToolName(part)
  const approvalId = part.approval.id
  const input = (part.input ?? {}) as Record<string, unknown>
  const work = describeWorkTool(name, input)
  const allowAlwaysShown = canAllowAlways(name, input)

  async function allowAlways() {
    setSaving(true)
    // En Work: una regla local por tipo de comando ("git commit *"), no la herramienta entera.
    const result = isWorkTool(name)
      ? await allowWorkRule(name, input)
      : await allowTool(name)
    setSaving(false)
    if (result.error) return setError(result.error)
    onApproval?.(approvalId, true)
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-sidebar p-4">
      <div className="flex items-start gap-2.5">
        <ShieldQuestionIcon className="mt-0.5 size-4 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">
            {work
              ? `¿Permites ${work.intent}?`
              : `¿Permites que use ${toolLabel(name)}?`}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {work
              ? workApprovalHint(name, input)
              : "Puede cambiar cosas fuera del chat. Esto es lo que va a enviar:"}
          </p>
        </div>
      </div>
      {work && hasWorkDetail(name) ? (
        <WorkDetail
          name={name}
          input={input}
        />
      ) : (
        <Fields value={part.input} />
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
      {correcting && (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            onApproval?.(approvalId, false, reason.trim() || undefined)
          }}
        >
          <input
            autoFocus
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="¿Qué prefieres que haga? (p. ej. «usa pnpm»)"
            maxLength={500}
            className="h-8 min-w-0 flex-1 rounded-lg bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <button
            type="submit"
            className="h-8 rounded-lg px-3 text-sm font-medium transition-colors hover:bg-muted"
          >
            Enviar
          </button>
        </form>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {!correcting && (
          <button
            type="button"
            onClick={() => setCorrecting(true)}
            disabled={saving}
            className="mr-auto h-8 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-60"
          >
            No, mejor…
          </button>
        )}
        <button
          type="button"
          onClick={() => onApproval?.(approvalId, false)}
          disabled={saving}
          className="h-8 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-60"
        >
          No
        </button>
        {allowAlwaysShown && (
          <button
            type="button"
            onClick={allowAlways}
            disabled={saving}
            title={
              isWorkTool(name)
                ? "No volverá a preguntar por este tipo de comando"
                : "No volverá a preguntar por esta herramienta"
            }
            className="flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-60"
          >
            {saving && <LoaderCircleIcon className="size-3.5 animate-spin" />}
            Sí, siempre
          </button>
        )}
        <button
          type="button"
          onClick={() => onApproval?.(approvalId, true)}
          disabled={saving}
          className="h-8 rounded-lg bg-foreground px-3 text-sm font-medium text-background transition-opacity hover:opacity-85 disabled:opacity-60"
        >
          Sí
        </button>
      </div>
    </div>
  )
}

/**
 * Los datos de una herramienta como campos que se leen ("query: precios"), no
 * como JSON. Lo que tiene más niveles se muestra compacto.
 */
function Fields({ title, value }: { title?: string; value: unknown }) {
  const entries =
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.entries(value)
      : value === undefined
        ? []
        : [["", value] as const]
  if (entries.length === 0) return null

  return (
    <div className="flex flex-col gap-1.5">
      {title && (
        <p className="text-xs font-medium text-muted-foreground">{title}</p>
      )}
      <dl className="flex max-h-56 flex-col gap-1.5 overflow-auto text-xs">
        {entries.map(([key, item]) => (
          <div
            key={key}
            className="flex min-w-0 gap-3"
          >
            {key && (
              <dt className="w-24 shrink-0 truncate text-muted-foreground">
                {key}
              </dt>
            )}
            <dd className="min-w-0 flex-1 break-words whitespace-pre-wrap">
              {typeof item === "string" ? item : JSON.stringify(item)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function callStatus(part: ToolPart): ToolCallInfo["status"] {
  if (part.state === "output-available") return "done"
  if (part.state === "output-error") return "failed"
  if (part.state === "output-denied") return "denied"
  if (part.state === "approval-responded" && !part.approval.approved) {
    return "denied"
  }
  return "running"
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return ""
  }
}
