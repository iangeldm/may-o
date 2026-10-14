"use client"

import { useState } from "react"
import { lintSkill } from "@may-o/agent/protocol"
import {
  BookOpenIcon,
  FileTextIcon,
  LightbulbIcon,
  PlusIcon,
  Trash2Icon
} from "lucide-react"
import { Markdown } from "@/components/markdown"
import { SITE } from "@/config/site"
import {
  type DraftSkill,
  type DraftSkillFile,
  emptySkillFile
} from "../../libs/draft"
import { Labeled, Segmented, TextArea, TextInput } from "./inputs"

const INSTRUCTIONS_PLACEHOLDER = `## Objetivo
El resultado bueno, en una frase.

## Proceso
1. Primer paso, concreto.
2. Para los criterios, lee references/criterios.md.

## Formato de salida
Cómo entrega la respuesta.

## Reglas
- Lo que nunca debe hacer.`

interface SkillFieldsProps {
  skill: DraftSkill
  onChange: (patch: Partial<DraftSkill>) => void
  onRemove: () => void
}

export function SkillFields({ skill, onChange, onRemove }: SkillFieldsProps) {
  const [preview, setPreview] = useState<"write" | "preview">("write")
  const tips = skill.instructions.trim()
    ? lintSkill({
        name: skill.name,
        description: skill.description,
        body: skill.instructions,
        files: skill.files.map((file) => file.path)
      })
    : []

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
        label="Qué hace y cuándo usarla"
        hint="La IA solo lee esto para decidir si la usa: di qué entrega y «Úsala cuando…»."
      >
        <TextInput
          value={skill.description}
          onChange={(event) => onChange({ description: event.target.value })}
          placeholder="Ej: Conversa en el idioma que practicas y corrige al final. Úsala cuando quieras practicar."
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
            placeholder={INSTRUCTIONS_PLACEHOLDER}
            rows={12}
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

      <SkillFiles
        files={skill.files}
        onChange={(files) => onChange({ files })}
      />

      {tips.length > 0 && (
        <div className="flex gap-2 rounded-lg bg-sidebar px-3 py-2.5 text-xs text-muted-foreground">
          <LightbulbIcon className="mt-0.5 size-3.5 shrink-0 text-warning" />
          <div className="flex flex-col gap-1">
            <p className="font-medium text-foreground">
              Para que la IA la siga mejor
            </p>
            <ul className="flex list-disc flex-col gap-0.5 pl-4">
              {tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </li>
  )
}

/**
 * Guías, plantillas y ejemplos de la skill: la IA los lee solo cuando las
 * instrucciones lo piden, así las instrucciones quedan cortas.
 */
function SkillFiles({
  files,
  onChange
}: {
  files: DraftSkillFile[]
  onChange: (files: DraftSkillFile[]) => void
}) {
  const max = SITE.limits.skills.maxFiles

  function update(key: string, patch: Partial<DraftSkillFile>) {
    onChange(
      files.map((file) => (file.key === key ? { ...file, ...patch } : file))
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-col">
          <span className="text-xs font-medium text-muted-foreground">
            Archivos de apoyo ({files.length}/{max})
          </span>
          <span className="text-xs text-muted-foreground">
            references/ (criterios, tablas), templates/ (formato de salida) o
            examples/ (un caso resuelto). Cítalos en las instrucciones.
          </span>
        </div>
        <button
          type="button"
          onClick={() => onChange([...files, emptySkillFile()])}
          disabled={files.length >= max}
          className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-50"
        >
          <PlusIcon className="size-3.5" />
          Archivo
        </button>
      </div>
      {files.length > 0 && (
        <ul className="flex flex-col gap-2">
          {files.map((file) => (
            <li
              key={file.key}
              className="flex flex-col gap-2 rounded-lg bg-sidebar p-3"
            >
              <div className="flex items-center gap-2">
                <FileTextIcon className="size-4 shrink-0 text-muted-foreground" />
                <input
                  value={file.path}
                  onChange={(event) =>
                    update(file.key, { path: event.target.value.toLowerCase() })
                  }
                  aria-label="Ruta del archivo"
                  placeholder="references/criterios.md"
                  spellCheck={false}
                  className="min-w-0 flex-1 bg-transparent font-mono text-xs outline-none placeholder:text-muted-foreground"
                />
                <span className="text-xs text-muted-foreground tabular-nums">
                  {file.content.length.toLocaleString("es-CO")}/
                  {SITE.limits.skills.fileLength.toLocaleString("es-CO")}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChange(files.filter((item) => item.key !== file.key))
                  }
                  aria-label={`Quitar ${file.path}`}
                  className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
                >
                  <Trash2Icon className="size-3.5" />
                </button>
              </div>
              <textarea
                value={file.content}
                onChange={(event) =>
                  update(file.key, { content: event.target.value })
                }
                aria-label={`Contenido de ${file.path}`}
                placeholder="Criterios, tablas, plantillas o un ejemplo resuelto, en Markdown."
                rows={6}
                maxLength={SITE.limits.skills.fileLength}
                className="w-full resize-y rounded-md bg-background px-3 py-2 font-mono text-[13px] leading-relaxed outline-none placeholder:text-muted-foreground"
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
