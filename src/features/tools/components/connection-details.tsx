"use client"

import { useState } from "react"
import {
  EyeIcon,
  LoaderCircleIcon,
  RefreshCwIcon,
  ShieldQuestionIcon
} from "lucide-react"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select"
import { testConnection } from "../actions/test-connection"
import { APPROVAL_MODES, requiresApproval } from "../libs/tool-names"
import type { ApprovalMode, Connection } from "../types"

/**
 * Lo que se ve al desplegar una conexión: cuándo pide permiso, sus
 * herramientas (y qué pasará al usar cada una) y "Probar conexión".
 */
export function ConnectionDetails({
  connection,
  onApprovalChange
}: {
  connection: Connection
  /** Devuelve el error, si hubo. */
  onApprovalChange: (approval: ApprovalMode) => Promise<string | undefined>
}) {
  const [testing, setTesting] = useState(false)
  const [feedback, setFeedback] = useState("")

  async function retest() {
    setTesting(true)
    const result = await testConnection(connection.id)
    setTesting(false)
    setFeedback(result.error ?? result.message ?? "")
  }

  async function changeApproval(approval: ApprovalMode) {
    setFeedback((await onApprovalChange(approval)) ?? "")
  }

  return (
    <div className="flex flex-col gap-3 px-4 pb-4 pl-11">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sidebar px-3 py-2">
        <span className="text-xs text-muted-foreground">
          Pedir permiso antes de usar sus herramientas
        </span>
        <Select
          value={connection.approval}
          onValueChange={(value) => changeApproval(value as ApprovalMode)}
        >
          <SelectTrigger
            size="sm"
            aria-label="Cuándo pedir permiso"
            className="border-0 bg-background text-xs dark:bg-background"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            {APPROVAL_MODES.map((mode) => (
              <SelectItem
                key={mode.value}
                value={mode.value}
                className="text-xs"
              >
                {mode.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {connection.tools.length > 0 && (
        <ul className="flex flex-col gap-1">
          {connection.tools.map((tool) => (
            <ToolItem
              key={tool.name}
              tool={tool}
              asks={requiresApproval({
                mode: connection.approval,
                readOnly: tool.readOnly,
                allowed: false
              })}
            />
          ))}
        </ul>
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={retest}
          disabled={testing}
          className="flex h-8 items-center gap-2 rounded-lg bg-sidebar px-3 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-60"
        >
          {testing ? (
            <LoaderCircleIcon className="size-3.5 animate-spin" />
          ) : (
            <RefreshCwIcon className="size-3.5" />
          )}
          Probar conexión
        </button>
        {feedback && (
          <p className="text-xs text-muted-foreground">{feedback}</p>
        )}
      </div>
    </div>
  )
}

/** Una herramienta del servidor y qué pasará al usarla. */
function ToolItem({
  tool,
  asks
}: {
  tool: Connection["tools"][number]
  /** Pedirá permiso antes de usarse. */
  asks: boolean
}) {
  const Icon = asks ? ShieldQuestionIcon : EyeIcon
  const note = asks
    ? "Pide permiso"
    : tool.readOnly
      ? "Solo lee"
      : "Sin permiso"

  return (
    <li className="flex items-start gap-2.5 rounded-lg bg-sidebar px-3 py-2">
      <Icon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-xs">{tool.name}</span>
        {tool.description && (
          <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
            {tool.description}
          </span>
        )}
      </span>
      <span className="shrink-0 text-xs text-muted-foreground">{note}</span>
    </li>
  )
}
