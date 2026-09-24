import {
  type PluginFilter,
  discoverSections,
  searchPlugins
} from "../../libs/filter-plugins"
import type { PluginSummary } from "../../types"
import { CardGrid, CardSection, EmptyNote } from "../discover/card-section"
import { FeaturedBanner } from "../discover/featured-banner"
import { PluginCard } from "../plugin-card"

interface DiscoverExtensionsProps {
  plugins: PluginSummary[]
  filter: PluginFilter
  /** Buscando, filtrando o con "Mostrar todo": una sola lista de resultados. */
  listing: boolean
  onShowAll: (sort: PluginFilter["sort"]) => void
}

/**
 * Descubrir extensiones: sin búsqueda, la destacada y las secciones (De
 * May-O, Populares, Nuevas); buscando, los resultados en una grilla.
 */
export function DiscoverExtensions({
  plugins,
  filter,
  listing,
  onShowAll
}: DiscoverExtensionsProps) {
  if (listing) {
    const results = searchPlugins(plugins, filter)
    if (results.length === 0) {
      return <EmptyNote>Nada coincide con la búsqueda.</EmptyNote>
    }
    return (
      <CardGrid>
        {results.map((plugin) => (
          <PluginCard
            key={plugin.id}
            plugin={plugin}
            installable
          />
        ))}
      </CardGrid>
    )
  }

  const { featured, official, popular, recent } = discoverSections(plugins)
  if (!featured && official.length + popular.length === 0) {
    return <EmptyNote>Todavía no hay extensiones publicadas.</EmptyNote>
  }

  return (
    <div className="flex flex-col gap-10">
      {featured && <FeaturedBanner plugin={featured} />}
      {official.length > 0 && (
        <CardSection title="De May-O">
          {official.map((plugin) => (
            <PluginCard
              key={plugin.id}
              plugin={plugin}
              installable
            />
          ))}
        </CardSection>
      )}
      {popular.length > 0 && (
        <CardSection
          title="Populares en la comunidad"
          onShowAll={() => onShowAll("popular")}
        >
          {popular.map((plugin) => (
            <PluginCard
              key={plugin.id}
              plugin={plugin}
              installable
            />
          ))}
        </CardSection>
      )}
      {recent.length > 0 && (
        <CardSection
          title="Nuevas"
          onShowAll={() => onShowAll("new")}
        >
          {recent.map((plugin) => (
            <PluginCard
              key={plugin.id}
              plugin={plugin}
              installable
            />
          ))}
        </CardSection>
      )}
    </div>
  )
}
