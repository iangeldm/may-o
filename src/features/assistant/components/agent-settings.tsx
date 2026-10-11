"use client"

import { useState, useTransition } from "react"
import { ArchiveIcon, XIcon } from "lucide-react"
import type { DesktopSettings } from "@/features/desktop"
import { getAgentKnowledge } from "@/features/work/actions/get-agent-knowledge"
import { saveAgentKnowledge } from "@/features/work/actions/save-agent-knowledge"
import { useActionData } from "@/hooks/use-action-data"
import type { ModelInfo } from "@/libs/ai/models"
import { findProvider } from "@/libs/ai/providers"
import { Section, Toggle } from "./settings-parts"

/*
 * Configuración → Asistente, lo del agente: el modelo barato, el revisor de
 * comandos, los trabajos programados, las instrucciones para todo (MAYO.md),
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
        <label className="flex flex-col gap-2 text-sm">
          <span>Modelo auxiliar</span>
          <select
            aria-label="Modelo auxiliar"
            value={settings.auxModel}
            onChange={(event) => update({ auxModel: event.target.value })}
            className="h-10 w-full cursor-pointer rounded-lg bg-sidebar px-3 text-sm outline-none focus:bg-muted"
          >
            <option value="">El de cada conversación</option>
            {models.map((model) => (
              <option
                key={model.id}
                value={model.id}
              >
                {model.name} ·{" "}
                {findProvider(model.source)?.name ?? model.source}
              </option>
            ))}
          </select>
          <span className="text-xs text-muted-foreground">
            Uno barato y rápido para resumir conversaciones largas, aprender de
            lo que hablan, elegir el modo y revisar comandos.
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
        description="Lo que May-O debe saber en todas las conversaciones de Work y por voz (además del MAYO.md o AGENTS.md de cada proyecto)."
      >
        <textarea
          aria-label="Instrucciones para todo"
          value={instructions ?? data?.instructions ?? ""}
          onChange={(event) => setInstructions(event.target.value)}
          rows={6}
          maxLength={40_000}
          placeholder="Ej.: Uso pnpm. Mis facturas van en Documentos/Facturas por año."
          className="w-full rounded-lg bg-sidebar p-3 text-sm outline-none focus:bg-muted"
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
                      className="flex items-start gap-2 rounded-lg bg-sidebar px-3 py-2 text-sm"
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
                className="flex items-start gap-2 rounded-lg bg-sidebar px-3 py-2 text-sm"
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
