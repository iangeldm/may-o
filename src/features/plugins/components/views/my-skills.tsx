import Link from "next/link"
import { BookOpenIcon, PlusIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { type PluginFilter, matches } from "../../libs/filter-plugins"
import type { PluginSummary, SkillItem } from "../../types"
import { CardGrid, EmptyNote } from "../discover/card-section"
import { CommandChip, IconTile, ItemCard } from "../discover/item-card"

/**
 * Mis skills: las de mis extensiones (creadas o instaladas), cada una con la
 * extensión de donde viene. Abrir una lleva a su extensión.
 */
export function MySkills({
  skills,
  plugins,
  filter
}: {
  skills: SkillItem[]
  plugins: PluginSummary[]
  filter: PluginFilter
}) {
  const pluginOf = new Map(plugins.map((plugin) => [plugin.id, plugin]))
  const shown = skills.filter((skill) =>
    matches(
      filter.query,
      `${skill.name} ${skill.command ?? ""} ${skill.description}`
    )
  )

  if (shown.length === 0 && filter.query) {
    return <EmptyNote>Nada coincide con la búsqueda.</EmptyNote>
  }

  return (
    <CardGrid>
      {shown.map((skill) => {
        const plugin = skill.pluginId ? pluginOf.get(skill.pluginId) : null

        return (
          <ItemCard
            key={skill.id}
            href={
              plugin ? `${SITE.routes.extensions}/${plugin.slug}` : undefined
            }
            icon={
              <IconTile>
                <BookOpenIcon />
              </IconTile>
            }
            title={skill.name}
            badge={skill.command && <CommandChip command={skill.command} />}
            description={skill.description || "Sin descripción"}
            meta={plugin ? `de ${plugin.name}` : "Skill suelta"}
          />
        )
      })}
      <Link
        href={`${SITE.routes.extensions}/new?kind=skill`}
        className="flex min-h-28 items-center justify-center gap-2 rounded-2xl bg-background/50 p-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
      >
        <PlusIcon className="size-4" />
        Crear skill
      </Link>
    </CardGrid>
  )
}
