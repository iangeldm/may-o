"use client"

import { useState, useTransition } from "react"
import { ChevronDownIcon, SearchIcon } from "lucide-react"
import { BrandLogo } from "@/components/brand-logo"
import { FormMessage } from "@/components/form/form-message"
import { Switch } from "@/components/switch"
import { groupBySource } from "@/libs/ai/model-visibility"
import { type ModelInfo, modelTraits } from "@/libs/ai/models"
import { findProvider } from "@/libs/ai/providers"
import type { Profile } from "@/types/profile"
import { updateHiddenModels } from "../../actions/update-hidden-models"
import { updateModelFilter } from "../../actions/update-model-filter"
import { AutoSaveSwitch } from "./auto-save-switch"
import { TabSection } from "./tab-section"
import { TabEmpty } from "./tab-status"

interface ModelsTabProps {
  profile: Profile
  /** Todos los modelos de tus claves, también los ocultos. */
  models: ModelInfo[]
  onOpenProviders: () => void
}

/**
 * Modelos: qué modelos se ven al elegir uno, con un switch por modelo y
 * agrupados por proveedor. Se guardan solo los ocultos: lo nuevo aparece solo.
 */
export function ModelsTab({
  profile,
  models,
  onOpenProviders
}: ModelsTabProps) {
  const [hidden, setHidden] = useState(profile.hiddenModels)
  const [error, setError] = useState("")
  const [, startSaving] = useTransition()
  const [query, setQuery] = useState("")

  if (profile.providers.length === 0) {
    return (
      <TabEmpty>
        Aún no tienes proveedores.{" "}
        <button
          type="button"
          onClick={onOpenProviders}
          className="font-medium text-foreground underline underline-offset-4"
        >
          Conecta uno en Proveedores
        </button>{" "}
        y aquí eliges qué modelos ver.
      </TabEmpty>
    )
  }

  // Se ve al instante; si no se guarda, vuelve a como estaba.
  function save(next: string[]) {
    const previous = hidden
    setHidden(next)
    startSaving(async () => {
      const result = await updateHiddenModels(next)
      setError(result.error ?? "")
      if (result.error) setHidden(previous)
    })
  }

  function setVisible(ids: string[], visible: boolean) {
    const rest = hidden.filter((id) => !ids.includes(id))
    save(visible ? rest : [...rest, ...ids])
  }

  const search = query.trim().toLowerCase()
  const groups = groupBySource(models)
    .map((group) => ({
      ...group,
      shown: search
        ? group.models.filter((model) =>
            `${model.name} ${model.id}`.toLowerCase().includes(search)
          )
        : group.models
    }))
    .filter((group) => group.shown.length > 0)

  return (
    <>
      <AutoSaveSwitch
        title="Dónde se aplica"
        label="Ocultarlos también en la Batalla de modelos"
        hint="Siempre se ocultan en el chat y en los proyectos. Apagado, la batalla muestra todos tus modelos."
        name="inBattle"
        defaultChecked={profile.hideModelsInBattle}
        action={updateModelFilter}
      />

      <TabSection
        title="Tus modelos"
        description="Apaga los que no uses: dejan de salir en el selector. Los modelos nuevos aparecen encendidos."
      >
        <label className="flex h-10 items-center gap-2 rounded-lg bg-sidebar px-3 text-sm transition-colors focus-within:bg-muted">
          <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className="sr-only">Buscar un modelo</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar un modelo"
            className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
          />
        </label>

        <FormMessage result={{ error }} />

        {groups.length === 0 ? (
          <TabEmpty>Ningún modelo coincide con “{query.trim()}”.</TabEmpty>
        ) : (
          <ul className="flex flex-col gap-1">
            {groups.map((group) => (
              <ProviderGroup
                /* Al empezar o dejar de buscar, cada grupo vuelve a su estado
                   inicial: abierto mientras se busca, así los resultados se
                   ven sin tocar nada. */
                key={`${group.source}-${search ? "search" : "list"}`}
                source={group.source}
                total={group.models}
                shown={group.shown}
                hidden={hidden}
                initiallyOpen={search.length > 0}
                onToggle={(id, visible) => setVisible([id], visible)}
                onAll={(visible) =>
                  setVisible(
                    group.models.map((model) => model.id),
                    visible
                  )
                }
              />
            ))}
          </ul>
        )}
      </TabSection>
    </>
  )
}

interface ProviderGroupProps {
  source: ModelInfo["source"]
  /** Todos los modelos del proveedor y los que deja ver el buscador. */
  total: ModelInfo[]
  shown: ModelInfo[]
  hidden: string[]
  /** Empieza cerrado; abierto solo al buscar. Siempre se puede plegar. */
  initiallyOpen: boolean
  onToggle: (id: string, visible: boolean) => void
  onAll: (visible: boolean) => void
}

function ProviderGroup({
  source,
  total,
  shown,
  hidden,
  initiallyOpen,
  onToggle,
  onAll
}: ProviderGroupProps) {
  const [open, setOpen] = useState(initiallyOpen)
  const name = findProvider(source)?.name ?? source
  const visibleCount = total.filter(
    (model) => !hidden.includes(model.id)
  ).length

  return (
    <li className="rounded-xl bg-sidebar">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors hover:bg-muted"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-background">
          <BrandLogo
            name={name}
            className="size-4"
          />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-medium">{name}</span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {visibleCount} de {total.length} visibles
          </span>
        </span>
        <ChevronDownIcon
          className={`size-4 shrink-0 text-muted-foreground transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="flex flex-col gap-1 px-1.5 pb-1.5">
          <div className="flex justify-end gap-1 px-1.5">
            <GroupAction onClick={() => onAll(true)}>Mostrar todos</GroupAction>
            <GroupAction onClick={() => onAll(false)}>
              Ocultar todos
            </GroupAction>
          </div>
          <ul className="flex flex-col">
            {shown.map((model) => (
              <li key={model.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-muted">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm">{model.name}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {[model.free ? "Gratis" : "", ...modelTraits(model)]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <Switch
                    checked={!hidden.includes(model.id)}
                    onChange={(event) =>
                      onToggle(model.id, event.currentTarget.checked)
                    }
                    aria-label={`Mostrar ${model.name}`}
                  />
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  )
}

function GroupAction({
  onClick,
  children
}: {
  onClick: () => void
  children: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-8 rounded-lg px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {children}
    </button>
  )
}
