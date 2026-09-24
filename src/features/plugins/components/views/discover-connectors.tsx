import { KeyRoundIcon, PlugIcon, PlusIcon } from "lucide-react"
import { SITE } from "@/config/site"
import {
  SUGGESTED_SERVERS,
  type SuggestedServer
} from "@/libs/mcp/suggested-servers"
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
  filter: PluginFilter
  /** Abre el editor de conexión con este servidor ya escrito. */
  onConnect: (server: SuggestedServer) => void
}

/**
 * Descubrir conectores: servidores públicos para conectar directo y los que
 * traen las extensiones publicadas (el "+" instala la extensión).
 */
export function DiscoverConnectors({
  plugins,
  filter,
  onConnect
}: DiscoverConnectorsProps) {
  const suggested = SUGGESTED_SERVERS.filter((server) =>
    matches(filter.query, `${server.name} ${server.description} ${server.url}`)
  )
  const fromPlugins = pluginServers(plugins, filter)

  if (suggested.length + fromPlugins.length === 0) {
    return <EmptyNote>No hay conectores que coincidan.</EmptyNote>
  }

  return (
    <div className="flex flex-col gap-10">
      {suggested.length > 0 && (
        <CardSection title="Para conectar directo">
          {suggested.map((server) => (
            <article
              key={server.url}
              className="flex gap-3.5 rounded-2xl bg-background p-4"
            >
              <IconTile>
                <PlugIcon />
              </IconTile>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{server.name}</p>
                <p className="mt-0.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                  {server.description}
                </p>
                <p className="mt-2 truncate font-mono text-xs text-muted-foreground">
                  {server.url}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onConnect(server)}
                aria-label={`Conectar ${server.name}`}
                title={`Conectar ${server.name}`}
                className="grid size-8 shrink-0 place-items-center rounded-full bg-sidebar transition-colors hover:bg-muted"
              >
                <PlusIcon className="size-4" />
              </button>
            </article>
          ))}
        </CardSection>
      )}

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
