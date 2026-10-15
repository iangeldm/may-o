"use client"

import { useState, useTransition } from "react"
import { getForeignAgents } from "@/features/work/actions/get-foreign-agents"
import { importForeignInstructions } from "@/features/work/actions/import-foreign-instructions"
import { importForeignSessionsAction } from "@/features/work/actions/import-foreign-sessions"
import { importMemory } from "@/features/work/actions/import-memory"
import { useActionData } from "@/hooks/use-action-data"
import { Section } from "./settings-parts"

/*
 * Configuración → Asistente → «Traer de otros agentes»: las conversaciones de
 * Claude Code, Codex y OpenCode de este equipo (solo el texto, como
 * conversaciones de Work), sus instrucciones globales y memorias copiadas de
 * ChatGPT o Claude. Nada sale del equipo.
 */

const PERIODS = [
  { days: 30, label: "Últimos 30 días" },
  { days: 90, label: "Últimos 90 días" },
  { days: 0, label: "Todas (hasta 200)" }
]

export function ImportAgents() {
  const [version, setVersion] = useState(0)
  const info = useActionData(getForeignAgents, String(version))
  const [days, setDays] = useState(30)
  const [memory, setMemory] = useState("")
  const [message, setMessage] = useState("")
  const [pending, start] = useTransition()

  // Fuera del escritorio (o sin sesión) no hay nada que traer.
  if (!info.data) return null
  const found = info.data.agents.filter((item) => item.sessions > 0)

  function run(action: () => Promise<{ message?: string; error?: string }>) {
    start(async () => {
      const result = await action()
      setMessage(result.error ?? result.message ?? "")
      setVersion((value) => value + 1)
    })
  }

  return (
    <Section
      title="Traer de otros agentes"
      description="Las conversaciones de Claude Code, Codex y OpenCode de este equipo (solo el texto, como conversaciones de Work), sus instrucciones y memorias que copies de ChatGPT o Claude. Todo queda aquí."
    >
      {found.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No encontré conversaciones de Claude Code, Codex ni OpenCode en este
          equipo.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>Cuáles</span>
            <select
              aria-label="Qué conversaciones traer"
              value={days}
              onChange={(event) => setDays(Number(event.target.value))}
              className="h-9 cursor-pointer rounded-lg bg-background px-3 text-sm outline-none focus:bg-muted"
            >
              {PERIODS.map((period) => (
                <option
                  key={period.days}
                  value={period.days}
                >
                  {period.label}
                </option>
              ))}
            </select>
          </label>
          {found.map((item) => (
            <div
              key={item.agent}
              className="flex items-center justify-between gap-3 text-sm"
            >
              <span>
                {item.label}
                <span className="text-muted-foreground">
                  {" "}
                  · {item.sessions}{" "}
                  {item.sessions === 1 ? "conversación" : "conversaciones"}
                </span>
              </span>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  run(() => importForeignSessionsAction(item.agent, days))
                }
                className="h-8 rounded-lg bg-background px-3 text-sm font-medium hover:bg-muted disabled:opacity-50"
              >
                Traer
              </button>
            </div>
          ))}
        </div>
      )}

      {info.data.instructions.map((item) => (
        <div
          key={item.agent}
          className="flex items-center justify-between gap-3 text-sm"
        >
          <span className="min-w-0">
            Instrucciones de {item.label}
            <span className="block truncate text-xs text-muted-foreground">
              {item.file}
            </span>
          </span>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => importForeignInstructions(item.agent))}
            className="h-8 shrink-0 rounded-lg bg-background px-3 text-sm font-medium hover:bg-muted disabled:opacity-50"
          >
            Agregar
          </button>
        </div>
      ))}

      <label className="flex flex-col gap-2 text-sm">
        <span>Memorias de ChatGPT o Claude</span>
        <textarea
          aria-label="Memorias para importar"
          value={memory}
          onChange={(event) => setMemory(event.target.value)}
          rows={4}
          maxLength={50_000}
          placeholder={
            "Una por línea. Ej.:\n- Vivo en Medellín\n- Trabajo con React y pnpm"
          }
          className="w-full rounded-lg bg-background p-3 text-sm outline-none focus:bg-muted"
        />
        <span className="text-xs text-muted-foreground">
          Cópialas de la sección de memoria de la configuración de ChatGPT o
          Claude. Lo que parezca una instrucción para la IA no entra.
        </span>
      </label>
      <button
        type="button"
        disabled={pending || !memory.trim()}
        onClick={() =>
          run(async () => {
            const result = await importMemory(memory)
            if (!result.error) setMemory("")
            return result
          })
        }
        className="h-8 self-end rounded-lg bg-foreground px-3 text-sm font-medium text-background disabled:opacity-50"
      >
        Agregar a la memoria
      </button>

      {message && (
        <p
          role="status"
          className="text-sm text-muted-foreground"
        >
          {message}
        </p>
      )}
    </Section>
  )
}
