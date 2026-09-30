"use client"

import { SearchIcon } from "lucide-react"
import type { PluginFilter } from "../libs/filter-plugins"
import { AddMenu } from "./add-menu"
import { FiltersMenu } from "./filters-menu"

/** Qué se muestra: skills, conectores (servidores MCP) o extensiones. */
export type ExtensionsKind = "skills" | "connectors" | "extensions"
/** Lo que ya es tuyo o lo que hay para descubrir. */
export type ExtensionsScope = "mine" | "discover"

const SEARCH_LABELS: Record<ExtensionsKind, string> = {
  skills: "Buscar skills",
  connectors: "Buscar conectores",
  extensions: "Buscar extensiones"
}

interface ExtensionsToolbarProps {
  kind: ExtensionsKind
  scope: ExtensionsScope
  onScopeChange: (scope: ExtensionsScope) => void
  filter: PluginFilter
  onFilterChange: (filter: PluginFilter) => void
  /** "Conectar servidor MCP" en el menú Agregar. */
  onConnect: () => void
}

export function ExtensionsToolbar({
  kind,
  scope,
  onScopeChange,
  filter,
  onFilterChange,
  onConnect
}: ExtensionsToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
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
