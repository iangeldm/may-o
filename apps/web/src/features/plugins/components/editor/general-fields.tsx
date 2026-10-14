"use client"

import { SITE } from "@/config/site"
import type { PluginDraftState } from "../../hooks/use-plugin-draft"
import { CATEGORIES, ICON_NAMES } from "../../libs/catalog"
import { PluginIcon } from "../plugin-icon"
import { Labeled, TextArea, TextInput } from "./inputs"

export function GeneralFields({ editor }: { editor: PluginDraftState }) {
  const { draft, setField } = editor

  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-background p-5">
      <h2 className="font-medium">El plugin</h2>

      <Labeled label="Nombre">
        <TextInput
          value={draft.name}
          onChange={(event) => setField("name", event.target.value)}
          placeholder="Ej: Tutor de idiomas"
          maxLength={SITE.limits.plugins.nameLength}
        />
      </Labeled>

      <Labeled
        label="Qué hace"
        hint={`Se muestra en el marketplace. De 10 a ${SITE.limits.plugins.descriptionLength} caracteres.`}
      >
        <TextArea
          value={draft.description}
          onChange={(event) => setField("description", event.target.value)}
          placeholder="Ej: Practica conversación en otro idioma y corrige tus errores."
          rows={2}
          maxLength={SITE.limits.plugins.descriptionLength}
        />
      </Labeled>

      <Labeled label="Categoría">
        <select
          value={draft.category}
          onChange={(event) => setField("category", event.target.value)}
          className="h-10 w-full rounded-lg bg-sidebar px-3 text-sm outline-none focus:bg-muted"
        >
          {CATEGORIES.map((category) => (
            <option
              key={category.id}
              value={category.id}
            >
              {category.label}
            </option>
          ))}
        </select>
      </Labeled>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Ícono</span>
        <div
          role="radiogroup"
          aria-label="Ícono"
          className="flex flex-wrap gap-1.5"
        >
          {ICON_NAMES.map((name) => (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={draft.icon === name}
              aria-label={name}
              onClick={() => setField("icon", name)}
              className="rounded-xl p-0.5 transition-shadow aria-checked:ring-2 aria-checked:ring-foreground"
            >
              <PluginIcon name={name} />
            </button>
          ))}
        </div>
      </div>

      <details className="group">
        <summary className="cursor-pointer text-xs font-medium text-muted-foreground select-none hover:text-foreground">
          Detalles técnicos
        </summary>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <Labeled
            label="Slug"
            hint="Su dirección en el marketplace."
          >
            <TextInput
              value={draft.slug}
              onChange={(event) => setField("slug", event.target.value)}
              placeholder="tutor-de-idiomas"
              spellCheck={false}
              maxLength={SITE.limits.plugins.slugLength}
            />
          </Labeled>
          <Labeled
            label="Versión"
            hint="Súbela al publicar cambios."
          >
            <TextInput
              value={draft.version}
              onChange={(event) => setField("version", event.target.value)}
              placeholder="1.0.0"
              spellCheck={false}
            />
          </Labeled>
          <Labeled label="Sitio web (opcional)">
            <TextInput
              type="url"
              value={draft.homepage}
              onChange={(event) => setField("homepage", event.target.value)}
              placeholder="https://…"
            />
          </Labeled>
        </div>
      </details>
    </section>
  )
}
