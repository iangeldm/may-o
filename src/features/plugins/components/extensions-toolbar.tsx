"use client"

import { SearchIcon } from "lucide-react"
import type { PluginFilter } from "../libs/filter-plugins"
import { AddMenu } from "./add-menu"
import { FiltersMenu } from "./filters-menu"

/** Qué se muestra: skills, conectores (servidores MCP) o extensiones. */
export type ExtensionsKind = "skills" | "connectors" | "extensions"
/** Lo que ya es tuyo o lo que hay para descubrir. */
export type ExtensionsScope = "mine" | "discover"

const KINDS: { id: ExtensionsKind; label: string }[] = [
  { id: "skills", label: "Skills" },
  { id: "connectors", label: "Conectores" },
  { id: "extensions", label: "Extensiones" }
]

const SEARCH_LABELS: Record<ExtensionsKind, string> = {
  skills: "Buscar skills",
  connectors: "Buscar conectores",
  extensions: "Buscar extensiones"
}

interface ExtensionsToolbarProps {
  kind: ExtensionsKind
  onKindChange: (kind: ExtensionsKind) => void
  scope: ExtensionsScope
  onScopeChange: (scope: ExtensionsScope) => void
  /** Cuántos tienes de cada tipo (se muestran junto a la pestaña). */
  counts: Record<ExtensionsKind, number>
  filter: PluginFilter
  onFilterChange: (filter: PluginFilter) => void
  /** "Conectar servidor MCP" en el menú Agregar. */
  onConnect: () => void
}

/**
 * La barra de Extensiones: el tipo (Skills · Conectores · Extensiones),
 * Mías o Descubrir, el buscador, los filtros (orden y categoría) y el menú
 * Agregar.
 */
export function ExtensionsToolbar({
  kind,
  onKindChange,
  scope,
  onScopeChange,
  counts,
  filter,
  onFilterChange,
  onConnect
}: ExtensionsToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="tablist"
        aria-label="Tipo"
        className="flex gap-1"
      >
        {KINDS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={kind === item.id}
            onClick={() => onKindChange(item.id)}
            className="flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground aria-selected:bg-muted aria-selected:text-foreground"
          >
            {item.label}
            {counts[item.id] > 0 && (
              <span className="text-xs text-muted-foreground tabular-nums">
                {counts[item.id]}
              </span>
            )}
          </button>
        ))}
      </div>

      <span
        aria-hidden
        className="mx-1 hidden h-5 w-px bg-border sm:block"
      />

      <div
        role="radiogroup"
        aria-label="Mostrar"
        className="flex gap-1 rounded-lg bg-sidebar p-1"
      >
        {(
          [
            ["mine", "Mías"],
            ["discover", "Descubrir"]
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={scope === id}
            onClick={() => onScopeChange(id)}
            className="h-7 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground aria-checked:bg-background aria-checked:text-foreground aria-checked:shadow-xs"
          >
            {label}
          </button>
        ))}
      </div>

      <div className="ml-auto flex w-full items-center gap-2 sm:w-auto">
        <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg bg-sidebar px-3 transition-colors focus-within:bg-muted sm:w-64 sm:flex-none">
          <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
          <input
            type="search"
            value={filter.query}
            onChange={(event) =>
              onFilterChange({ ...filter, query: event.target.value })
            }
            placeholder={SEARCH_LABELS[kind]}
            aria-label={SEARCH_LABELS[kind]}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>

        <FiltersMenu
          filter={filter}
          onFilterChange={onFilterChange}
        />
        <AddMenu onConnect={onConnect} />
      </div>
    </div>
  )
}
