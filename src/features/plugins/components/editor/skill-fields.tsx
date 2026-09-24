"use client"

import { useState } from "react"
import { BookOpenIcon, Trash2Icon } from "lucide-react"
import { Markdown } from "@/components/markdown"
import { SITE } from "@/config/site"
import type { DraftSkill } from "../../libs/draft"
import { Labeled, Segmented, TextArea, TextInput } from "./inputs"

interface SkillFieldsProps {
  skill: DraftSkill
  onChange: (patch: Partial<DraftSkill>) => void
  onRemove: () => void
}

/**
 * Una skill del plugin: nombre, comando "/", cuándo usarla e instrucciones en
 * Markdown, con vista previa de cómo se leen.
 */
export function SkillFields({ skill, onChange, onRemove }: SkillFieldsProps) {
  const [preview, setPreview] = useState<"write" | "preview">("write")

  return (
    <li className="flex flex-col gap-4 rounded-2xl bg-background p-5">
      <div className="flex items-center gap-2">
        <BookOpenIcon className="size-4 text-muted-foreground" />
        <p className="min-w-0 flex-1 truncate font-medium">
          {skill.name || "Skill sin nombre"}
          {skill.command && (
            <code className="ml-2 rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs font-normal">
              /{skill.command}
            </code>
          )}
        </p>
        <button
          type="button"
          onClick={onRemove}
          aria-label="Quitar esta skill"
          className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
        >
          <Trash2Icon className="size-4" />
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <Labeled label="Nombre">
          <TextInput
            value={skill.name}
            onChange={(event) => onChange({ name: event.target.value })}
            placeholder="Ej: Practicar conversación"
            maxLength={SITE.limits.skills.nameLength}
          />
        </Labeled>
        <Labeled label="Comando (opcional)">
          <span className="flex h-10 items-center rounded-lg bg-sidebar px-3 text-sm transition-colors focus-within:bg-muted">
            <span className="text-muted-foreground">/</span>
            <input
              value={skill.command}
              onChange={(event) =>
                onChange({ command: event.target.value.toLowerCase() })
              }
              placeholder="practicar"
              maxLength={24}
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
            />
          </span>
        </Labeled>
      </div>

      <Labeled
        label="Cuándo usarla"
        hint="La IA lee esto para decidir si la usa."
      >
        <TextInput
          value={skill.description}
          onChange={(event) => onChange({ description: event.target.value })}
          placeholder="Ej: Cuando la persona quiere practicar un idioma"
          maxLength={SITE.limits.skills.descriptionLength}
        />
      </Labeled>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Instrucciones (Markdown)
          </span>
          <div className="w-40">
            <Segmented
              label="Vista de las instrucciones"
              value={preview}
              options={[
                { value: "write", label: "Escribir" },
                { value: "preview", label: "Vista previa" }
              ]}
              onChange={setPreview}
            />
          </div>
        </div>
        {preview === "write" ? (
          <TextArea
            value={skill.instructions}
            onChange={(event) => onChange({ instructions: event.target.value })}
            aria-label="Instrucciones"
            placeholder={
              "Qué debe hacer la IA, paso a paso:\n- Responde en el idioma que practica.\n- Corrige sus errores al final."
            }
            rows={8}
            maxLength={SITE.limits.skills.instructionsLength}
            className="font-mono text-[13px]"
          />
        ) : (
          <div className="min-h-40 rounded-lg bg-sidebar px-4 py-3 text-sm">
            {skill.instructions.trim() ? (
              <Markdown
                text={skill.instructions}
                isWriting={false}
              />
            ) : (
              <p className="text-muted-foreground">Nada que mostrar aún.</p>
            )}
          </div>
        )}
      </div>
    </li>
  )
}
