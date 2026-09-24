import type { PluginSummary } from "../types"

/*
 * Buscar, ordenar y agrupar extensiones para la página de Extensiones: la
 * vista "Descubrir" (secciones y resultados) y las skills o servidores que
 * traen las extensiones publicadas, mostrados sueltos.
 */

export type PluginSort = "popular" | "new"

export interface PluginFilter {
  query: string
  category: string | null
  sort: PluginSort
}

/** Una skill de una extensión publicada, para mostrarla sola. */
export interface PluginSkillItem {
  plugin: PluginSummary
  skill: PluginSummary["skills"][number]
}

/** Un servidor MCP de una extensión publicada, para mostrarlo solo. */
export interface PluginServerItem {
  plugin: PluginSummary
  server: PluginSummary["servers"][number]
}

/** Las secciones de "Descubrir" cuando no se está buscando. */
export interface DiscoverSections {
  /** La destacada: la oficial más instalada que la persona aún no tiene. */
  featured: PluginSummary | null
  official: PluginSummary[]
  popular: PluginSummary[]
  recent: PluginSummary[]
}

/** Las publicadas que cumplen el filtro, en el orden pedido. */
export function searchPlugins(
  plugins: PluginSummary[],
  { query, category, sort }: PluginFilter
): PluginSummary[] {
  return plugins
    .filter((plugin) => plugin.status === "published")
    .filter((plugin) => !category || plugin.category === category)
    .filter((plugin) => matches(query, pluginText(plugin)))
    .sort(sort === "new" ? byNewest : byPopularity)
}

/** Las secciones de Descubrir (ninguna repite la destacada). */
export function discoverSections(
  plugins: PluginSummary[],
  size = 6
): DiscoverSections {
  const published = plugins.filter((plugin) => plugin.status === "published")
  const featured =
    published
      .filter((plugin) => plugin.official && !plugin.installed)
      .sort(byPopularity)[0] ?? null
  const rest = published.filter((plugin) => plugin.id !== featured?.id)

  return {
    featured,
    official: rest.filter((plugin) => plugin.official).sort(byPopularity),
    popular: rest
      .filter((plugin) => !plugin.official)
      .sort(byPopularity)
      .slice(0, size),
    recent: [...rest].sort(byNewest).slice(0, size)
  }
}

/** Las skills de las extensiones que cumplen el filtro, una por tarjeta. */
export function pluginSkills(
  plugins: PluginSummary[],
  filter: PluginFilter
): PluginSkillItem[] {
  return searchPlugins(plugins, { ...filter, query: "" }).flatMap((plugin) =>
    plugin.skills
      .filter((skill) =>
        matches(
          filter.query,
          `${skill.name} ${skill.command ?? ""} ${skill.description} ${plugin.name}`
        )
      )
      .map((skill) => ({ plugin, skill }))
  )
}

/** Los servidores de las extensiones que cumplen el filtro, uno por tarjeta. */
export function pluginServers(
  plugins: PluginSummary[],
  filter: PluginFilter
): PluginServerItem[] {
  return searchPlugins(plugins, { ...filter, query: "" }).flatMap((plugin) =>
    plugin.servers
      .filter((server) =>
        matches(filter.query, `${server.name} ${server.url} ${plugin.name}`)
      )
      .map((server) => ({ plugin, server }))
  )
}

/** ¿El texto contiene lo buscado? Sin importar mayúsculas ni tildes. */
export function matches(query: string, text: string): boolean {
  const wanted = normalize(query)
  return !wanted || normalize(text).includes(wanted)
}

function pluginText(plugin: PluginSummary): string {
  return `${plugin.name} ${plugin.description} ${plugin.authorName}`
}

/** Oficiales primero, luego las más instaladas. */
function byPopularity(a: PluginSummary, b: PluginSummary): number {
  return Number(b.official) - Number(a.official) || b.installs - a.installs
}

function byNewest(a: PluginSummary, b: PluginSummary): number {
  return (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "")
}

/** Minúsculas y sin tildes, para buscar "traduccion" y hallar "Traducción". */
function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
}
