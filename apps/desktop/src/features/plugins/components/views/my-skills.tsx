import Link from "next/link"
import { BookOpenIcon, PlusIcon } from "lucide-react"
import { SITE } from "@/config/site"
import type { Skill } from "@/features/skills"
import { plural } from "@/libs/format"
import { type PluginFilter, matches } from "../../libs/filter-plugins"
import type { PluginSummary } from "../../types"
import { CardGrid, EmptyNote } from "../discover/card-section"
import { CommandChip, IconTile, ItemCard } from "../discover/item-card"

export function MySkills({
  skills,
  plugins,
  filter
}: {
  skills: Skill[]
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
            meta={[
              plugin
                ? `de ${plugin.name}`
                : skill.hubRef
                  ? `de GitHub · ${skill.hubRef}`
                  : "Skill suelta",
              skill.fileCount ? plural(skill.fileCount, "guía", "guías") : ""
            ]
              .filter(Boolean)
              .join(" · ")}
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
