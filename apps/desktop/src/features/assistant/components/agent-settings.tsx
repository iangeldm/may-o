"use client"

import { useState, useTransition } from "react"
import { MAX_STEPS_RANGE } from "@may-o/agent/protocol"
import { ArchiveIcon, XIcon } from "lucide-react"
import type { DesktopSettings } from "@/features/desktop"
import { getAgentKnowledge } from "@/features/work/actions/get-agent-knowledge"
import { saveAgentKnowledge } from "@/features/work/actions/save-agent-knowledge"
import { useActionData } from "@/hooks/use-action-data"
import { IMAGE_MODELS } from "@/libs/ai/image-models"
import type { ModelInfo } from "@/libs/ai/models"
import { findProvider } from "@/libs/ai/providers"
import { Section, Toggle } from "./settings-parts"

/*
 * Configuración → Asistente, lo del agente: el modelo barato, el de los
 * subagentes, los pasos por turno, el revisor de
 * comandos, los trabajos programados, las instrucciones para todo (AGENTS.md),
 * lo que aprendió (memoria) y sus skills. Todo de este equipo.
 */

interface AgentSettingsProps {
  settings: DesktopSettings
  update: (patch: Partial<DesktopSettings>) => void
  /** Los modelos que manejan herramientas. */
  models: ModelInfo[]
}

export function AgentSettings({
  settings,
  update,
  models
}: AgentSettingsProps) {
  // Sube al guardar: vuelve a leer lo que sabe el agente.
  const [version, setVersion] = useState(0)
  const knowledge = useActionData(getAgentKnowledge, String(version))
  const data = knowledge.data
  const [instructions, setInstructions] = useState<string | null>(null)
  const [message, setMessage] = useState("")
  const [pending, start] = useTransition()

  function save(change: Parameters<typeof saveAgentKnowledge>[0]) {
    start(async () => {
      const result = await saveAgentKnowledge(change)
      setMessage(result.error ?? result.message ?? "")
      setVersion((value) => value + 1)
    })
  }

  return (
    <>
      <Section
        title="Agente"
        description="Cómo trabaja May-O en Work y por voz."
      >
        <ModelSelect
          label="Modelo auxiliar"
          hint="Uno barato y rápido para resumir conversaciones largas, aprender de lo que hablan, elegir el modo y revisar comandos."
          value={settings.auxModel}
          models={models}
          onChange={(auxModel) => update({ auxModel })}
        />
        <ModelSelect
          label="Modelo de subagentes"
          hint="Explora el código e investiga mientras el principal decide. Uno rápido (p. ej. Haiku o Sonnet con Opus de principal) gasta mucho menos."
          value={settings.subagentModel}
          models={models}
          onChange={(subagentModel) => update({ subagentModel })}
        />
        <ModelSelect
          label="Modelo de respaldo"
          hint="Si el modelo de Work o de la voz falla (sin saldo, caído, sin internet), el mismo paso sigue con este. Uno local (Ollama, LM Studio) sirve también sin conexión."
          value={settings.fallbackModel}
          empty="Ninguno"
          models={models}
          onChange={(fallbackModel) => update({ fallbackModel })}
        />
        <ModelSelect
          label="Modelo para ver imágenes"
          hint="Mira capturas, fotos y gráficos de tu equipo cuando se lo pides. Elige uno si el de la conversación no ve imágenes."
          value={settings.visionModel}
          models={models.filter((model) => model.vision)}
          onChange={(visionModel) => update({ visionModel })}
        />
        <label className="flex flex-col gap-2 text-sm">
          <span>Modelo para crear imágenes</span>
          <select
            aria-label="Modelo para crear imágenes"
            value={settings.imageModel}
            onChange={(event) => update({ imageModel: event.target.value })}
            className="h-10 w-full cursor-pointer rounded-lg bg-background px-3 text-sm outline-none focus:bg-muted"
          >
            <option value="">Ninguno (no crea imágenes)</option>
            {IMAGE_MODELS.map((model) => (
              <option
                key={model.id}
                value={model.id}
              >
                {model.name}
              </option>
            ))}
          </select>
          <span className="text-xs text-muted-foreground">
            Crea imágenes cuando se lo pides y las guarda en la carpeta de
            trabajo (o en Imágenes/May-O). Usa tu clave de OpenAI o Google (la
            de este equipo o la de tu cuenta).
          </span>
        </label>
        <label className="flex flex-col gap-2 text-sm">
          <span>Pasos por turno</span>
          <input
            type="number"
            aria-label="Pasos por turno"
            min={MAX_STEPS_RANGE.min}
            max={MAX_STEPS_RANGE.max}
            step={10}
            /* Se guarda al salir del campo: mientras se escribe «1» de «150» no vale. */
            key={settings.maxSteps}
            defaultValue={settings.maxSteps}
            onBlur={(event) => {
              const { min, max } = MAX_STEPS_RANGE
              const value = Math.round(Number(event.target.value))
              const maxSteps = Number.isFinite(value)
                ? Math.min(Math.max(value, min), max)
                : settings.maxSteps
              if (maxSteps !== settings.maxSteps) update({ maxSteps })
              else event.target.value = String(maxSteps)
            }}
            className="h-10 w-32 rounded-lg bg-background px-3 text-sm outline-none focus:bg-muted"
          />
          <span className="text-xs text-muted-foreground">
            Cuántas acciones (leer, editar, correr pruebas…) puede encadenar en
            una respuesta de Work antes de parar y resumir. Si se repite o da
            vueltas, se detiene antes.
          </span>
        </label>
        <Toggle
          label="Revisar comandos en modo Auto"
          hint="Antes de correr un comando, el modelo auxiliar lo revisa; si duda, te pregunta."
          checked={settings.smartReview}
          onChange={(smartReview) => update({ smartReview })}
        />
        <Toggle
          label="Trabajos programados"
          hint="Lo que le pides «cada lunes», «cada hora»… corre con May-O abierta o en la bandeja."
          checked={settings.jobs}
          onChange={(jobs) => update({ jobs })}
        />
      </Section>

      <Section
        title="Instrucciones para todo"
        description="Lo que May-O debe saber en todas las conversaciones de Work y por voz (además del AGENTS.md de cada proyecto)."
      >
        <textarea
          aria-label="Instrucciones para todo"
          value={instructions ?? data?.instructions ?? ""}
          onChange={(event) => setInstructions(event.target.value)}
          rows={6}
          maxLength={40_000}
          placeholder="Ej.: Uso pnpm. Mis facturas van en Documentos/Facturas por año."
          className="w-full rounded-lg bg-background p-3 text-sm outline-none focus:bg-muted"
        />
        <button
          type="button"
          disabled={pending || instructions === null}
          onClick={() =>
            save({ kind: "instructions", text: instructions ?? "" })
          }
          className="h-8 self-end rounded-lg bg-foreground px-3 text-sm font-medium text-background disabled:opacity-50"
        >
          Guardar
        </button>
      </Section>

      <Section
        title="Lo que aprendió"
        description="Hechos que May-O guardó para todas las sesiones. Puedes borrar lo que no quieras que recuerde."
      >
        {(["USER", "MEMORY"] as const).map((file) => {
          const entries = data?.memory[file] ?? []
          const percent = data?.usage.find(
            (item) => item.file === file
          )?.percent
          return (
            <div
              key={file}
              className="flex flex-col gap-1.5"
            >
              <p className="text-xs font-medium text-muted-foreground">
                {file === "USER" ? "Sobre ti" : "Sobre tu equipo y proyectos"}
                {percent !== undefined && ` · ${percent}% del espacio`}
              </p>
              {entries.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nada todavía.</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {entries.map((entry) => (
                    <li
                      key={entry}
                      className="flex items-start gap-2 rounded-lg bg-background px-3 py-2 text-sm"
                    >
                      <span className="min-w-0 flex-1">{entry}</span>
                      <button
                        type="button"
                        aria-label="Olvidar"
                        title="Olvidar"
                        disabled={pending}
                        onClick={() =>
                          save({ kind: "forget", file, text: entry })
                        }
                        className="text-muted-foreground hover:text-foreground"
                      >
                        <XIcon className="size-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        })}
      </Section>

      <Section
        title="Tus skills"
        description="Procedimientos que guardaste o que May-O aprendió. Las que creó May-O y nadie usa en 30 días se archivan solas."
      >
        {(data?.skills ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Ninguna todavía. Pídele «guarda cómo lo hicimos como una skill».
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {data?.skills.map((skill) => (
              <li
                key={skill.name}
                className="flex items-start gap-2 rounded-lg bg-background px-3 py-2 text-sm"
              >
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{skill.name}</span>
                  {skill.description && (
                    <span className="text-muted-foreground">
                      {" "}
                      · {skill.description}
                    </span>
                  )}
                  {skill.byAgent && (
                    <span className="text-xs text-muted-foreground">
                      {" "}
                      (la creó May-O)
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  aria-label="Archivar"
                  title="Archivar"
                  disabled={pending}
                  onClick={() =>
                    save({ kind: "archiveSkill", name: skill.name })
                  }
                  className="text-muted-foreground hover:text-foreground"
                >
                  <ArchiveIcon className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {message && (
        <p
          role="status"
          className="text-sm text-muted-foreground"
        >
          {message}
        </p>
      )}
    </>
  )
}

interface ModelSelectProps {
  label: string
  hint: string
  value: string
  /** La opción vacía ("" en el ajuste). */
  empty?: string
  models: ModelInfo[]
  onChange: (value: string) => void
}

function ModelSelect({
  label,
  hint,
  value,
  empty = "El de cada conversación",
  models,
  onChange
}: ModelSelectProps) {
  return (
    <label className="flex flex-col gap-2 text-sm">
      <span>{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full cursor-pointer rounded-lg bg-background px-3 text-sm outline-none focus:bg-muted"
      >
        <option value="">{empty}</option>
        {models.map((model) => (
          <option
            key={model.id}
            value={model.id}
          >
            {model.name} · {findProvider(model.source)?.name ?? model.source}
          </option>
        ))}
      </select>
      <span className="text-xs text-muted-foreground">{hint}</span>
    </label>
  )
}
