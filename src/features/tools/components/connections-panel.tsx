"use client"

import { useState } from "react"
import { PlusIcon } from "lucide-react"
import { useConnectionList } from "../hooks/use-connection-list"
import type { Connection, ToolPermission } from "../types"
import { ConnectionDialog, type ConnectionDraft } from "./connection-dialog"
import { ConnectionRow } from "./connection-row"
import { ConnectionsEmpty } from "./connections-empty"
import { ToolPermissions } from "./tool-permissions"

const BLANK: ConnectionDraft = {
  id: null,
  name: "",
  url: "",
  authType: "none",
  headerName: "",
  secretHint: null
}

/**
 * Las conexiones MCP de la persona (la pestaña "Conexiones" de
 * Extensiones): la lista, el botón para agregar una, el editor y las
 * herramientas permitidas siempre.
 */
export function ConnectionsPanel({
  connections,
  permissions,
  startWith = null
}: {
  connections: Connection[]
  permissions: ToolPermission[]
  /** Abrir de una vez el editor con este servidor (o vacío). */
  startWith?: { name: string; url: string } | null
}) {
  const list = useConnectionList(connections)
  const [draft, setDraft] = useState<ConnectionDraft | null>(
    startWith ? { ...BLANK, ...startWith } : null
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">
          Servidores MCP conectados a tu cuenta. Funcionan con los modelos que
          usan herramientas; los que trae una extensión llevan la marca
          Extensión.
        </p>
        <button
          type="button"
          onClick={() => setDraft(BLANK)}
          className="flex h-10 items-center gap-2 rounded-lg bg-sidebar px-4 text-sm font-medium transition-colors hover:bg-muted"
        >
          <PlusIcon className="size-4" />
          Nueva conexión
        </button>
      </div>

      {list.connections.length === 0 ? (
        <ConnectionsEmpty
          onUseServer={(server) =>
            setDraft({ ...BLANK, name: server.name, url: server.url })
          }
        />
      ) : (
        <ul className="flex flex-col gap-2 rounded-[28px] bg-sidebar p-3 md:p-4">
          {list.connections.map((connection) => (
            <ConnectionRow
              key={connection.id}
              connection={connection}
              onToggle={(enabled) => list.toggle(connection.id, enabled)}
              onApprovalChange={(approval) =>
                list.setApproval(connection.id, approval)
              }
              onEdit={() =>
                setDraft({
                  id: connection.id,
                  name: connection.name,
                  url: connection.url,
                  authType: connection.authType,
                  headerName: connection.headerName ?? "",
                  secretHint: connection.secretHint
                })
              }
              onDelete={() => list.remove(connection.id)}
            />
          ))}
        </ul>
      )}

      <ToolPermissions
        permissions={permissions}
        connections={list.connections}
      />

      <ConnectionDialog
        draft={draft}
        onClose={() => setDraft(null)}
      />
    </div>
  )
}
