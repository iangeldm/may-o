"use client"

import { useEffect, useState } from "react"
import { PlusIcon } from "lucide-react"
import { SITE } from "@/config/site"
import type { CatalogConnector } from "@/libs/mcp/catalog"
import { useConnectionList } from "../hooks/use-connection-list"
import type { Connection, ToolPermission } from "../types"
import { ConnectDialog } from "./connect-dialog"
import { ConnectionDialog, type ConnectionDraft } from "./connection-dialog"
import { ConnectionRow } from "./connection-row"
import { ConnectorCatalog } from "./connector-catalog"
import { ToolPermissions } from "./tool-permissions"

const BLANK: ConnectionDraft = {
  id: null,
  name: "",
  url: "",
  authType: "none",
  headerName: "",
  secretHint: null
}

/** Con qué abrir el panel: un conector del catálogo o un servidor escrito. */
export type ConnectStart =
  { catalogId: string } | { name: string; url: string } | null

interface ConnectionsPanelProps {
  connections: Connection[]
  permissions: ToolPermission[]
  connectors: CatalogConnector[]
  /** Abrir de una vez un conector o el editor con un servidor. */
  startWith?: ConnectStart
  /** Lo que trae la vuelta de iniciar sesión en un conector (OAuth). */
  notice?: { connected?: string; error?: string }
}

/**
 * Mías → Conectores: la lista, el catálogo, el editor de un servidor propio y
 * los permisos.
 */
export function ConnectionsPanel({
  connections,
  permissions,
  connectors,
  startWith = null,
  notice
}: ConnectionsPanelProps) {
  const list = useConnectionList(connections)

  // El aviso viene en la URL (?connected=…): se quita para que recargar no lo repita.
  useEffect(() => {
    if (!notice) return
    const url = new URL(window.location.href)
    url.searchParams.delete("connected")
    url.searchParams.delete("oauth_error")
    window.history.replaceState(null, "", url)
  }, [notice])
  const start = startWithState(startWith, connectors)
  const [draft, setDraft] = useState<ConnectionDraft | null>(start.draft)
  const [connecting, setConnecting] = useState<CatalogConnector | null>(
    start.connector
  )

  // Del catálogo: los de clave abren el editor; el resto, "Conectar".
  function choose(connector: CatalogConnector) {
    if (connector.auth !== "bearer") return setConnecting(connector)
    setDraft(catalogDraft(connector))
  }

  return (
    <div className="flex flex-col gap-4">
      {notice?.connected && (
        <p className="rounded-xl bg-success/12 px-4 py-3 text-sm text-success">
          {notice.connected} quedó conectado. Ya puedes usarlo en el chat.
        </p>
      )}
      {notice?.error && (
        <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {notice.error}
        </p>
      )}

      {list.connections.length > 0 && (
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

      <section className="flex flex-col gap-4 rounded-[28px] bg-sidebar p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg font-semibold tracking-tight">
              {list.connections.length === 0
                ? "Conecta tus servicios"
                : "Conecta más servicios"}
            </h2>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Con MCP, {SITE.brand.name} usa tus apps en el chat: busca, lee y
              actúa por ti. Funciona con los modelos que usan herramientas, y lo
              que cambia algo siempre te pide permiso.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDraft(BLANK)}
            className="flex h-10 shrink-0 items-center gap-2 rounded-lg bg-background px-4 text-sm font-medium transition-colors hover:bg-muted"
          >
            <PlusIcon className="size-4" />
            Servidor propio
          </button>
        </div>
        <ConnectorCatalog
          connectors={connectors}
          connections={list.connections}
          onChoose={choose}
        />
      </section>

      <ToolPermissions
        permissions={permissions}
        connections={list.connections}
      />

      <ConnectionDialog
        draft={draft}
        onClose={() => setDraft(null)}
      />
      <ConnectDialog
        connector={connecting}
        onClose={() => setConnecting(null)}
      />
    </div>
  )
}

/** Qué abrir al montar el panel, según `startWith`. */
function startWithState(
  startWith: ConnectStart,
  connectors: CatalogConnector[]
): { draft: ConnectionDraft | null; connector: CatalogConnector | null } {
  if (!startWith) return { draft: null, connector: null }
  if ("url" in startWith) {
    return { draft: { ...BLANK, ...startWith }, connector: null }
  }

  const connector = connectors.find((item) => item.id === startWith.catalogId)
  if (!connector) return { draft: null, connector: null }
  if (connector.auth !== "bearer") return { draft: null, connector }

  return { draft: catalogDraft(connector), connector: null }
}

/** Un conector del catálogo que pide clave, listo para pegarla en el editor. */
function catalogDraft(connector: CatalogConnector): ConnectionDraft {
  return {
    ...BLANK,
    name: connector.name,
    url: connector.url,
    authType: "bearer",
    keyLabel: connector.keyLabel,
    keyUrl: connector.keyUrl
  }
}
