import Link from "next/link"
import { PlusIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { type PluginFilter, matches } from "../../libs/filter-plugins"
import type { PluginSummary } from "../../types"
import { CardGrid, EmptyNote } from "../discover/card-section"
import { PluginCard } from "../plugin-card"

/**
 * Mis extensiones: las que creaste (privadas, en revisión o publicadas) y
 * las que instalaste, más una tarjeta para crear otra.
 */
export function MyExtensions({
  plugins,
  filter
}: {
  plugins: PluginSummary[]
  filter: PluginFilter
}) {
  const mine = plugins
    .filter((plugin) => plugin.mine || plugin.installed)
    .filter((plugin) => !filter.category || plugin.category === filter.category)
    .filter((plugin) =>
      matches(filter.query, `${plugin.name} ${plugin.description}`)
    )
    .sort((a, b) => Number(b.mine) - Number(a.mine))

  if (mine.length === 0 && filter.query) {
    return <EmptyNote>Nada coincide con la búsqueda.</EmptyNote>
  }

  return (
    <CardGrid>
      {mine.map((plugin) => (
        <PluginCard
          key={plugin.id}
          plugin={plugin}
        />
      ))}
      <Link
        href={`${SITE.routes.extensions}/new`}
        className="flex min-h-28 items-center justify-center gap-2 rounded-2xl bg-background/50 p-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
      >
        <PlusIcon className="size-4" />
        Crear extensión
      </Link>
    </CardGrid>
  )
}
