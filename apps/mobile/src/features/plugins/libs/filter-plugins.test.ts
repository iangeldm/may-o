// Copiado de may-o/src/features/plugins/libs/filter-plugins.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import type { PluginSummary } from "../types"
import {
  discoverSections,
  matches,
  pluginServers,
  pluginSkills,
  searchPlugins
} from "./filter-plugins"

function plugin(overrides: Partial<PluginSummary>): PluginSummary {
  return {
    id: overrides.slug ?? "x",
    slug: "x",
    name: "X",
    description: "",
    category: "datos",
    icon: "sparkles",
    version: "1.0.0",
    authorName: "Ana",
    official: false,
    installs: 0,
    status: "published",
    installed: false,
    mine: false,
    skillCount: 0,
    serverCount: 0,
    skills: [],
    servers: [],
    publishedAt: "2026-09-01",
    ...overrides
  }
}

const PLUGINS = [
  plugin({ slug: "popular", name: "Popular", installs: 50 }),
  plugin({
    slug: "oficial",
    name: "Oficial",
    official: true,
    installs: 3,
    servers: [{ name: "DeepWiki", url: "https://x.com/mcp", needsKey: false }]
  }),
  plugin({
    slug: "traduccion",
    name: "Traducción",
    category: "idiomas",
    publishedAt: "2026-09-20",
    skills: [{ name: "Traducir", command: "traducir", description: "" }]
  }),
  plugin({ slug: "borrador", name: "Borrador", status: "draft", mine: true })
]

const ALL = { query: "", category: null, sort: "popular" as const }

describe("searchPlugins", () => {
  it("solo publicadas: oficiales primero, luego las más instaladas", () => {
    expect(searchPlugins(PLUGINS, ALL).map((item) => item.slug)).toEqual([
      "oficial",
      "popular",
      "traduccion"
    ])
  })

  it("ordena por nuevas, busca sin tildes y filtra por categoría", () => {
    expect(searchPlugins(PLUGINS, { ...ALL, sort: "new" })[0].slug).toBe(
      "traduccion"
    )
    expect(
      searchPlugins(PLUGINS, { ...ALL, query: "traduccion" })
    ).toHaveLength(1)
    expect(
      searchPlugins(PLUGINS, { ...ALL, category: "idiomas" })
    ).toHaveLength(1)
  })
})

describe("discoverSections", () => {
  it("destaca la oficial más instalada y no la repite", () => {
    const sections = discoverSections(PLUGINS)
    expect(sections.featured?.slug).toBe("oficial")
    expect(sections.official).toHaveLength(0)
    expect(sections.popular.map((item) => item.slug)).toEqual([
      "popular",
      "traduccion"
    ])
    expect(sections.recent[0].slug).toBe("traduccion")
  })

  it("no destaca una que ya está instalada", () => {
    const installed = PLUGINS.map((item) =>
      item.official ? { ...item, installed: true } : item
    )
    expect(discoverSections(installed).featured).toBeNull()
  })
})

describe("pluginSkills y pluginServers", () => {
  it("muestra cada skill o servidor con su extensión y los busca", () => {
    expect(pluginSkills(PLUGINS, ALL)[0].skill.command).toBe("traducir")
    expect(pluginSkills(PLUGINS, { ...ALL, query: "nada" })).toHaveLength(0)
    expect(pluginServers(PLUGINS, ALL)[0].plugin.slug).toBe("oficial")
  })
})

describe("matches", () => {
  it("ignora mayúsculas y tildes", () => {
    expect(matches("CAFE", "un café")).toBe(true)
    expect(matches("", "lo que sea")).toBe(true)
  })
})
