import {
  CheckIcon,
  KeyRoundIcon,
  LogInIcon,
  PlugIcon,
  PlusIcon
} from "lucide-react"
import { StatusPill } from "@/components/status-pill"
import { SITE } from "@/config/site"
import type { ConnectStart, ConnectionStatus } from "@/features/tools"
import { CONNECTOR_GROUPS, type CatalogConnector } from "@/libs/mcp/catalog"
import {
  type PluginFilter,
  matches,
  pluginServers
} from "../../libs/filter-plugins"
import type { PluginSummary } from "../../types"
import { CardSection, EmptyNote } from "../discover/card-section"
import { InstallButton } from "../discover/install-button"
import { IconTile, ItemCard } from "../discover/item-card"

interface DiscoverConnectorsProps {
  plugins: PluginSummary[]
  connectors: CatalogConnector[]
  /** El estado de los que ya agregó, por id del catálogo. */
  statuses: Record<string, ConnectionStatus>
  filter: PluginFilter
  /** Lleva a Mías → Conectores con ese conector listo para conectar. */
  onConnect: (start: ConnectStart) => void
}

const AUTH_NOTES = {
  oauth: "Inicias sesión",
  bearer: "Con clave",
  none: "Sin clave"
}

export function DiscoverConnectors({
  plugins,
  connectors,
  statuses,
  filter,
  onConnect
}: DiscoverConnectorsProps) {
  const catalog = connectors.filter((connector) =>
    matches(
      filter.query,
      `${connector.name} ${connector.description} ${connector.group}`
    )
  )
  const fromPlugins = pluginServers(plugins, filter)

  if (catalog.length + fromPlugins.length === 0) {
    return <EmptyNote>No hay conectores que coincidan.</EmptyNote>
  }

  return (
    <div className="flex flex-col gap-10">
      {CONNECTOR_GROUPS.map((group) => {
        const items = catalog.filter((connector) => connector.group === group)
        if (items.length === 0) return null

        return (
          <CardSection
            key={group}
            title={group}
          >
            {items.map((connector) => (
              <CatalogCard
                key={connector.id}
                connector={connector}
                status={statuses[connector.id]}
                onConnect={() => onConnect({ catalogId: connector.id })}
              />
            ))}
          </CardSection>
        )
      })}

      {fromPlugins.length > 0 && (
        <CardSection title="En extensiones">
          {fromPlugins.map(({ plugin, server }) => (
            <ItemCard
              key={`${plugin.id}-${server.name}`}
              href={`${SITE.routes.extensions}/${plugin.slug}`}
              icon={
                <IconTile>
                  <PlugIcon />
                </IconTile>
              }
              title={server.name}
              badge={
                server.needsKey && (
                  <KeyRoundIcon
                    aria-label="Pide clave"
                    className="size-3.5 shrink-0 text-muted-foreground"
                  />
                )
              }
              description={plugin.description}
              meta={`de ${plugin.name} · ${server.url}`}
              action={<InstallButton plugin={plugin} />}
            />
          ))}
        </CardSection>
      )}
    </div>
  )
}

/** Un servicio del catálogo con su botón "+" para conectarlo. */
function CatalogCard({
  connector,
  status,
  onConnect
}: {
  connector: CatalogConnector
  status?: ConnectionStatus
  onConnect: () => void
}) {
  const connected = status?.tone === "success"
  const AuthIcon = connector.auth === "bearer" ? KeyRoundIcon : LogInIcon

  return (
    <article className="flex gap-3.5 rounded-2xl bg-background p-4">
      <IconTile>
        <span className="font-heading text-sm font-semibold">
          {connector.name.charAt(0)}
        </span>
      </IconTile>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{connector.name}</p>
        <p className="mt-0.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
          {connector.description}
        </p>
        <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
          {status ? (
            <StatusPill tone={status.tone}>{status.label}</StatusPill>
          ) : (
            <>
              <AuthIcon className="size-3" />
              {AUTH_NOTES[connector.auth]}
            </>
          )}
        </div>
      </div>
      {connected ? (
        <span
          title="Conectado: adminístralo en Mías → Conectores"
          aria-label="Conectado"
          className="grid size-8 shrink-0 place-items-center rounded-full bg-success/15 text-success"
        >
          <CheckIcon className="size-4" />
        </span>
      ) : (
        <button
          type="button"
          onClick={onConnect}
          aria-label={`Conectar ${connector.name}`}
          title={`Conectar ${connector.name}`}
          className="grid size-8 shrink-0 place-items-center rounded-full bg-sidebar transition-colors hover:bg-muted"
        >
          <PlusIcon className="size-4" />
        </button>
      )}
    </article>
  )
}
