"use client"

import { useState } from "react"
import {
  type DynamicToolUIPart,
  type ToolUIPart,
  getToolOrDynamicToolName
} from "ai"
import {
  BookOpenIcon,
  BrainIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  GlobeIcon,
  LoaderCircleIcon,
  PlugIcon,
  SearchIcon,
  ShieldQuestionIcon,
  XIcon
} from "lucide-react"
import { allowTool } from "../actions/allow-tool"
import { toolLabel } from "../libs/tool-names"

type ToolPart = ToolUIPart | DynamicToolUIPart

const ICONS: Record<string, typeof PlugIcon> = {
  load_skill: BookOpenIcon,
  search_documents: SearchIcon,
  remember: BrainIcon,
  read_url: GlobeIcon,
  current_datetime: ClockIcon
}

/**
 * Una herramienta que usó la IA: nombre, estado y, al abrirla, lo que envió
 * y lo que recibió. Si pide permiso, muestra qué quiere hacer con "No",
 * "Sí, siempre" (se recuerda para esa herramienta) y "Sí".
 */
export function ToolCall({
  part,
  onApproval
}: {
  part: ToolPart
  /** Responde a un pedido de permiso (`approval.id`). */
  onApproval?: (approvalId: string, approved: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const name = getToolOrDynamicToolName(part)
  const Icon = ICONS[name] ?? PlugIcon
  const label = callLabel(name, part.input)

  if (part.state === "approval-requested") {
    const approvalId = part.approval.id

    async function allowAlways() {
      setSaving(true)
      const result = await allowTool(name)
      setSaving(false)
      if (result.error) {
        setError(result.error)
        return
      }
      onApproval?.(approvalId, true)
    }

    return (
      <div className="flex flex-col gap-3 rounded-xl bg-sidebar p-3">
        <div className="flex items-start gap-2.5">
          <ShieldQuestionIcon className="mt-0.5 size-4 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">¿Permites que use “{label}”?</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Revisa lo que va a enviar. Puede cambiar cosas fuera del chat.
            </p>
          </div>
        </div>
        <Payload value={part.input} />
        {error && <p className="text-xs text-destructive">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => onApproval?.(approvalId, false)}
            disabled={saving}
            className="h-8 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-60"
          >
            No
          </button>
          <button
            type="button"
            onClick={allowAlways}
            disabled={saving}
            title="No volverá a preguntar por esta herramienta"
            className="flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-60"
          >
            {saving && <LoaderCircleIcon className="size-3.5 animate-spin" />}
            Sí, siempre
          </button>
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

  const status = toolStatus(part)

  return (
    <div className="rounded-xl bg-sidebar">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm"
      >
        <Icon className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span
          className={`flex shrink-0 items-center gap-1.5 text-xs ${status.tone}`}
        >
          {status.icon}
          {status.text}
        </span>
        <ChevronDownIcon
          className={`size-4 shrink-0 text-muted-foreground transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="flex flex-col gap-2 px-3 pb-3">
          <Payload
            title="Envió"
            value={part.input}
          />
          {part.state === "output-available" && (
            <Payload
              title="Recibió"
              value={part.output}
            />
          )}
          {part.state === "output-error" && (
            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {part.errorText}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

/** El nombre de la herramienta; con `load_skill`, también qué skill cargó. */
function callLabel(name: string, input: unknown) {
  const skill = (input as { name?: unknown } | undefined)?.name
  if (name === "load_skill" && typeof skill === "string" && skill.trim()) {
    return `Usó la skill «${skill.trim()}»`
  }
  return toolLabel(name)
}

/** Datos de la herramienta en JSON, legibles y con scroll si son largos. */
function Payload({ title, value }: { title?: string; value: unknown }) {
  if (value === undefined) return null
  const text = JSON.stringify(value, null, 2)
  if (!text || text === "{}") return null

  return (
    <div>
      {title && (
        <p className="pb-1 text-xs font-medium text-muted-foreground">
          {title}
        </p>
      )}
      <pre className="max-h-48 overflow-auto rounded-lg bg-background px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre-wrap">
        {text}
      </pre>
    </div>
  )
}

function toolStatus(part: ToolPart) {
  if (part.state === "output-available") {
    return {
      text: "Listo",
      tone: "text-muted-foreground",
      icon: <CheckIcon className="size-3.5" />
    }
  }
  if (part.state === "output-error") {
    return {
      text: "Falló",
      tone: "text-destructive",
      icon: <XIcon className="size-3.5" />
    }
  }
  if (part.state === "output-denied") {
    return {
      text: "No permitida",
      tone: "text-muted-foreground",
      icon: <XIcon className="size-3.5" />
    }
  }
  if (part.state === "approval-responded") {
    return {
      text: part.approval.approved ? "Permitida" : "No permitida",
      tone: "text-muted-foreground",
      icon: <LoaderCircleIcon className="size-3.5 animate-spin" />
    }
  }
  return {
    text: "Usando…",
    tone: "text-muted-foreground",
    icon: <LoaderCircleIcon className="size-3.5 animate-spin" />
  }
}
