import { BookOpenIcon } from "lucide-react"
import { StatusPill } from "@/components/status-pill"
import { SITE } from "@/config/site"
import { type PluginFilter, pluginSkills } from "../../libs/filter-plugins"
import type { PluginSummary } from "../../types"
import { CardGrid, EmptyNote } from "../discover/card-section"
import { InstallButton } from "../discover/install-button"
import { CommandChip, IconTile, ItemCard } from "../discover/item-card"

export function DiscoverSkills({
  plugins,
  filter
}: {
  plugins: PluginSummary[]
  filter: PluginFilter
}) {
  const items = pluginSkills(plugins, filter)
  if (items.length === 0) {
    return <EmptyNote>No hay skills que coincidan.</EmptyNote>
  }

  return (
    <CardGrid>
      {items.map(({ plugin, skill }) => (
        <ItemCard
          key={`${plugin.id}-${skill.name}`}
          href={`${SITE.routes.extensions}/${plugin.slug}`}
          icon={
            <IconTile>
              <BookOpenIcon />
            </IconTile>
          }
          title={skill.name}
          badge={skill.command && <CommandChip command={skill.command} />}
          description={skill.description || plugin.description}
          meta={`de ${plugin.name} · ${plugin.official ? SITE.brand.name : plugin.authorName || "Anónimo"}`}
          status={
            plugin.installed && <StatusPill tone="success">Activa</StatusPill>
          }
          action={<InstallButton plugin={plugin} />}
        />
      ))}
    </CardGrid>
  )
}
