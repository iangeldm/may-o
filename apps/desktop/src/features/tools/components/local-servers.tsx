"use client"

import { useState } from "react"
import { PlusIcon, TerminalIcon, Trash2Icon } from "lucide-react"
import { Switch } from "@/components/switch"
import { useActionData } from "@/hooks/use-action-data"
import { getLocalServers } from "../actions/get-local-servers"
import { removeLocalServer } from "../actions/remove-local-server"
import { saveLocalServer } from "../actions/save-local-server"
import { APPROVAL_MODES } from "../libs/tool-names"
import type { ApprovalMode, LocalServerSummary } from "../types"

// Servidores conocidos, listos para agregar (necesitan Node.js instalado).
const TEMPLATES = [
  {
    name: "Archivos",
    command: "npx",
    args: [
      "-y",
      "@modelcontextprotocol/server-filesystem",
      "~/Documents",
      "~/Downloads"
    ],
    approval: "writes" as ApprovalMode
  },
  {
    name: "Memoria",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-memory"],
    approval: "never" as ApprovalMode
  }
]

interface Draft {
  id: string | null
  name: string
  command: string
  args: string
  approval: ApprovalMode
}

const EMPTY: Draft = {
  id: null,
  name: "",
  command: "",
  args: "",
  approval: "writes"
}

/**
 * Servidores MCP locales (stdio) de este equipo: programas que May-O arranca y
 * usa como conectores, en el chat y en el asistente de voz.
 */
export function LocalServers() {
  const servers = useActionData(getLocalServers)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ error?: string; message?: string }>({})

  async function save(input: Parameters<typeof saveLocalServer>[0]) {
    setBusy(true)
    const result = await saveLocalServer(input)
    setBusy(false)
    setNotice(result)
    if (result.error) return false
    servers.setData(await getLocalServers())
    return true
  }

  async function submit() {
    if (!draft) return
    const saved = await save({
      id: draft.id,
      name: draft.name,
      command: draft.command,
      args: splitArgs(draft.args),
      approval: draft.approval,
      enabled: true
    })
    if (saved) setDraft(null)
  }

  async function remove(id: string) {
    await removeLocalServer(id)
    servers.setData((servers.data ?? []).filter((item) => item.id !== id))
  }

  const list = servers.data ?? []

  return (
    <div className="flex flex-col gap-3">
      {list.map((server) => (
        <ServerRow
          key={server.id}
          server={server}
          disabled={busy}
          onToggle={(enabled) => void save({ ...server, enabled })}
          onEdit={() =>
            setDraft({
              id: server.id,
              name: server.name,
              command: server.command,
              args: server.args.join(" "),
              approval: server.approval
            })
          }
          onRemove={() => void remove(server.id)}
        />
      ))}

      {draft ? (
        <div className="flex flex-col gap-2 rounded-xl bg-muted/40 p-3">
          <input
            value={draft.name}
            onChange={(event) =>
              setDraft({ ...draft, name: event.target.value })
            }
            placeholder="Nombre (p. ej. Archivos)"
            maxLength={40}
            className="h-9 rounded-lg bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <div className="flex gap-2">
            <input
              value={draft.command}
              onChange={(event) =>
                setDraft({ ...draft, command: event.target.value })
              }
              placeholder="Comando (npx, uvx, node…)"
              spellCheck={false}
              className="h-9 w-40 rounded-lg bg-background px-3 font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <input
              value={draft.args}
              onChange={(event) =>
                setDraft({ ...draft, args: event.target.value })
              }
              placeholder="Argumentos"
              spellCheck={false}
              className="h-9 min-w-0 flex-1 rounded-lg bg-background px-3 font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>Pedir permiso</span>
            <select
              value={draft.approval}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  approval: event.target.value as ApprovalMode
                })
              }
              className="h-9 rounded-lg bg-background px-3"
            >
              {APPROVAL_MODES.map((mode) => (
                <option
                  key={mode.value}
                  value={mode.value}
                >
                  {mode.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="h-8 rounded-lg px-3 text-sm transition-colors hover:bg-muted"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void submit()}
              disabled={busy}
              className="h-8 rounded-lg bg-foreground px-3 text-sm font-medium text-background transition-opacity hover:opacity-85 disabled:opacity-50"
            >
              {busy ? "Arrancando…" : "Probar y guardar"}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDraft(EMPTY)}
            className="flex h-8 items-center gap-1.5 rounded-lg bg-foreground px-3 text-sm font-medium text-background transition-opacity hover:opacity-85"
          >
            <PlusIcon className="size-3.5" />
            Servidor local
          </button>
          {TEMPLATES.filter(
            (template) => !list.some((item) => item.name === template.name)
          ).map((template) => (
            <button
              key={template.name}
              type="button"
              disabled={busy}
              onClick={() =>
                void save({ id: null, ...template, enabled: true })
              }
              className="h-8 rounded-lg bg-muted/60 px-3 text-sm transition-colors hover:bg-muted disabled:opacity-50"
            >
              + {template.name}
            </button>
          ))}
        </div>
      )}

      {busy && !draft && (
        <p className="text-sm text-muted-foreground">Arrancando el servidor…</p>
      )}
      {notice.error && (
        <p className="text-sm text-destructive">{notice.error}</p>
      )}
      {notice.message && !notice.error && (
        <p className="text-sm text-muted-foreground">{notice.message}</p>
      )}
    </div>
  )
}

function ServerRow({
  server,
  disabled,
  onToggle,
  onEdit,
  onRemove
}: {
  server: LocalServerSummary
  disabled: boolean
  onToggle: (enabled: boolean) => void
  onEdit: () => void
  onRemove: () => void
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-muted/40 px-3 py-2.5">
      <TerminalIcon className="size-4 shrink-0 text-muted-foreground" />
      <button
        type="button"
        onClick={onEdit}
        className="min-w-0 flex-1 text-left"
      >
        <p className="truncate text-sm font-medium">{server.name}</p>
        <p className="truncate font-mono text-xs text-muted-foreground">
          {server.command} {server.args.join(" ")}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {server.tools.length} herramientas
        </p>
      </button>
      <Switch
        checked={server.enabled}
        disabled={disabled}
        onChange={(event) => onToggle(event.target.checked)}
        aria-label={`Activar ${server.name}`}
      />
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Quitar ${server.name}`}
        className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
      >
        <Trash2Icon className="size-4" />
      </button>
    </div>
  )
}

/** `-y "@x/y" ~/Docs` → ["-y", "@x/y", "~/Docs"] (respeta comillas). */
function splitArgs(text: string): string[] {
  return [...text.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(
    (match) => match[1] ?? match[2] ?? match[3]
  )
}
