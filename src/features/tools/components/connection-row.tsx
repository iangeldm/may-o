"use client"

import { useState } from "react"
import {
  ChevronDownIcon,
  LogInIcon,
  PencilIcon,
  PuzzleIcon,
  Trash2Icon
} from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { StatusPill } from "@/components/status-pill"
import { Switch } from "@/components/switch"
import { formatRelativeDate } from "@/libs/format"
import { reconnectConnection } from "../actions/reconnect-connection"
import { connectionStatus } from "../libs/connection-status"
import type { ApprovalMode, Connection } from "../types"
import { ConnectionDetails } from "./connection-details"

interface ConnectionRowProps {
  connection: Connection
  onToggle: (enabled: boolean) => Promise<string | undefined>
  onApprovalChange: (approval: ApprovalMode) => Promise<string | undefined>
  onEdit: () => void
  onDelete: () => Promise<string | undefined>
}

export function ConnectionRow({
  connection,
  onToggle,
  onApprovalChange,
  onEdit,
  onDelete
}: ConnectionRowProps) {
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState("")

  // Iniciar sesión en el servicio (la primera vez o si venció).
  async function login() {
    const result = await reconnectConnection(connection.id)
    if (result.redirect) return window.location.assign(result.redirect)
    setError(result.error ?? "")
  }

  async function toggle(enabled: boolean) {
    setError((await onToggle(enabled)) ?? "")
  }

  async function remove() {
    const failure = await onDelete()
    if (failure) return setError(failure)
    setConfirming(false)
  }

  return (
    <li className="group rounded-2xl bg-background">
      <div className="flex items-start gap-3 p-4">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-start gap-3 text-left"
        >
          <ChevronDownIcon
            className={`mt-1 size-4 shrink-0 text-muted-foreground transition-transform duration-200 ${open ? "" : "-rotate-90"}`}
          />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{connection.name}</span>
              {connection.fromPlugin && (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <PuzzleIcon className="size-3" />
                  Extensión
                </span>
              )}
            </span>
            <span className="mt-0.5 block truncate text-xs text-muted-foreground">
              {connection.url}
            </span>
            <StatusLine connection={connection} />
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {connection.needsLogin && (
            <button
              type="button"
              onClick={login}
              className="flex h-8 items-center gap-1.5 rounded-lg bg-foreground px-3 text-xs font-medium text-background transition-opacity hover:opacity-85"
            >
              <LogInIcon className="size-3.5" />
              Conectar
            </button>
          )}
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Editar ${connection.name}`}
            className="grid size-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
          >
            <PencilIcon className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label={`Eliminar ${connection.name}`}
            className="grid size-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-destructive md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
          >
            <Trash2Icon className="size-4" />
          </button>
          <Switch
            checked={connection.enabled}
            onChange={(event) => toggle(event.target.checked)}
            aria-label={`${connection.enabled ? "Apagar" : "Activar"} ${connection.name}`}
            className="ml-2"
          />
        </div>
      </div>

      {error && !confirming && (
        <p className="px-4 pb-3 pl-11 text-xs text-destructive">{error}</p>
      )}

      {open && (
        <ConnectionDetails
          connection={connection}
          onApprovalChange={onApprovalChange}
        />
      )}

      <ConfirmDialog
        open={confirming}
        onOpenChange={(isOpen) => {
          setError("")
          setConfirming(isOpen)
        }}
        title="¿Eliminar conexión?"
        confirmLabel="Eliminar"
        onConfirm={remove}
        error={error}
      >
        “{connection.name}” y su clave se borrarán. May-O dejará de usar sus
        herramientas.
      </ConfirmDialog>
    </li>
  )
}

/** Su estado con color y el detalle: herramientas, el error o qué falta. */
function StatusLine({ connection }: { connection: Connection }) {
  const status = connectionStatus(connection)
  const count = connection.tools.length

  let detail = count === 1 ? "1 herramienta" : `${count} herramientas`
  if (connection.checkedAt) {
    detail += ` · probada ${formatRelativeDate(connection.checkedAt)}`
  }
  if (connection.needsLogin)
    detail = `Inicia sesión en ${connection.name} para usarla.`
  else if (connection.lastError) detail = connection.lastError

  return (
    <span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <StatusPill tone={status.tone}>{status.label}</StatusPill>
      <span
        className={
          connection.lastError && !connection.needsLogin
            ? "text-destructive"
            : ""
        }
      >
        {detail}
      </span>
    </span>
  )
}
