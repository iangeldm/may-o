"use client"

import { CheckIcon, KeyRoundIcon, LogInIcon, PlusIcon } from "lucide-react"
import { StatusPill } from "@/components/status-pill"
import { CONNECTOR_GROUPS, type CatalogConnector } from "@/libs/mcp/catalog"
import {
  type ConnectionStatus,
  catalogStatuses
} from "../libs/connection-status"
import type { Connection } from "../types"

const AUTH_NOTES = {
  oauth: "Inicias sesión",
  bearer: "Con clave",
  none: "Sin clave"
}

export function ConnectorCatalog({
  connectors,
  connections,
  onChoose
}: {
  connectors: CatalogConnector[]
  connections: Connection[]
  onChoose: (connector: CatalogConnector) => void
}) {
  const statuses = catalogStatuses(connections)

  return (
    <div className="flex flex-col gap-6">
      {CONNECTOR_GROUPS.map((group) => {
        const items = connectors.filter((item) => item.group === group)
        if (items.length === 0) return null

        return (
          <section key={group}>
            <h3 className="px-1 pb-2 text-xs font-medium text-muted-foreground">
              {group}
            </h3>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((connector) => (
                <li key={connector.id}>
                  <ConnectorCard
                    connector={connector}
                    status={statuses[connector.id]}
                    onChoose={() => onChoose(connector)}
                  />
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function ConnectorCard({
  connector,
  status,
  onChoose
}: {
  connector: CatalogConnector
  status?: ConnectionStatus
  onChoose: () => void
}) {
  const connected = status?.tone === "success"
  const AuthIcon = connector.auth === "bearer" ? KeyRoundIcon : LogInIcon

  return (
    <button
      type="button"
      onClick={onChoose}
      disabled={connected}
      className="group flex h-full w-full items-start gap-3 rounded-2xl bg-background p-3.5 text-left transition-shadow hover:shadow-sm disabled:cursor-default disabled:hover:shadow-none"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted font-heading text-sm font-semibold">
        {connector.name.charAt(0)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">
          {connector.name}
        </span>
        <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-muted-foreground">
          {connector.description}
        </span>
        <span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {status ? (
            <StatusPill tone={status.tone}>{status.label}</StatusPill>
          ) : (
            <span className="flex items-center gap-1">
              <AuthIcon className="size-3" />
              {AUTH_NOTES[connector.auth]}
            </span>
          )}
        </span>
      </span>
      <span
        className={`grid size-7 shrink-0 place-items-center rounded-full transition-colors ${connected ? "bg-success/15 text-success" : "bg-sidebar group-hover:bg-muted"}`}
      >
        {connected ? (
          <CheckIcon
            aria-label="Conectado"
            className="size-3.5"
          />
        ) : (
          <PlusIcon
            aria-label={`Conectar ${connector.name}`}
            className="size-3.5"
          />
        )}
      </span>
    </button>
  )
}
