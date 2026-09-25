"use client"

import { SlidersHorizontalIcon } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import { CATEGORIES } from "../libs/catalog"
import type { PluginFilter, PluginSort } from "../libs/filter-plugins"

/** El botón de filtros: ordenar (más instaladas o nuevas) y categoría. */
export function FiltersMenu({
  filter,
  onFilterChange
}: {
  filter: PluginFilter
  onFilterChange: (filter: PluginFilter) => void
}) {
  // Un punto en el botón avisa que hay un filtro puesto.
  const filtered = filter.category !== null || filter.sort !== "popular"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Filtros"
        title="Ordenar y filtrar"
        className={`relative grid size-9 shrink-0 place-items-center rounded-lg transition-colors hover:bg-muted aria-expanded:bg-muted ${filtered ? "text-foreground" : "text-muted-foreground"}`}
      >
        <SlidersHorizontalIcon className="size-4" />
        {filtered && (
          <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-foreground" />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-52 rounded-xl p-1"
      >
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Ordenar
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={filter.sort}
          onValueChange={(sort) =>
            onFilterChange({ ...filter, sort: sort as PluginSort })
          }
        >
          <DropdownMenuRadioItem value="popular">
            Más instaladas
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="new">Nuevas</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Categoría
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={filter.category ?? "all"}
          onValueChange={(value) =>
            onFilterChange({
              ...filter,
              category: value === "all" ? null : value
            })
          }
        >
          <DropdownMenuRadioItem value="all">Todas</DropdownMenuRadioItem>
          {CATEGORIES.map((category) => (
            <DropdownMenuRadioItem
              key={category.id}
              value={category.id}
            >
              {category.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
