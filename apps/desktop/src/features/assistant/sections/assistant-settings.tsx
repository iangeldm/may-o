"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ActivityIcon, DownloadIcon, FolderOpenIcon } from "lucide-react"
import { SITE } from "@/config/site"
import {
  type SttStatus,
  type WhisperModel,
  getDesktop,
  useDesktopSettings,
  useSttStatus
} from "@/features/desktop"
import { LocalServers } from "@/features/tools"
import { CallOptions, setSpeechRate, speechRate } from "@/features/voice"
import { WorkHubSkills } from "@/features/work"
import type { ModelInfo } from "@/libs/ai/models"
import { findProvider } from "@/libs/ai/providers"
import { cn } from "@/libs/utils"
import { AgentSettings } from "../components/agent-settings"
import { ImportAgents } from "../components/import-agents"
import { RoutinesEditor } from "../components/routines-editor"
import { Choice, Section, Toggle } from "../components/settings-parts"

const MODELS: { id: WhisperModel; label: string; detail: string }[] = [
  {
    id: "base-q5_1",
    label: "Rápido",
    detail: "57 MB · bien en equipos modestos"
  },
  { id: "small-q5_1", label: "Equilibrado", detail: "181 MB · entiende mejor" },
  {
    id: "large-v3-turbo-q5_0",
    label: "Preciso",
    detail: "547 MB · el mejor español, pide más equipo"
  }
]

const HOURS = Array.from({ length: 13 }, (_, index) => index + 4)

/**
 * Configuración → Asistente (solo en el escritorio): la palabra de
 * activación, la voz, whisper local, los avisos que da solo, arrancar con
 * Windows y las rutinas.
 */
export function AssistantSettings({ models }: { models: ModelInfo[] }) {
  const [settings, update] = useDesktopSettings()
  // Para actuar necesita herramientas (los del navegador no las tienen).
  const brains = models.filter(
    (model) => model.tools && model.source !== "browser"
  )
  const stt = useSttStatus()
  const nvidia = useNvidia()

  if (!settings) {
    return <p className="text-sm text-muted-foreground">Cargando…</p>
  }

  return (
    <>
      <Section
        title="Despertar"
        description={`Dile «${SITE.assistant.wakePhrase}» o empieza con su nombre («Mayo, abre Spotify») desde cualquier app, o usa Ctrl+Alt+Espacio. Lo que oye se entiende aquí mismo: nada sale de tu equipo hasta que le hablas.`}
      >
        <Toggle
          label={`Escuchar «${SITE.assistant.wakePhrase}» en segundo plano`}
          checked={settings.wakeWord}
          onChange={(wakeWord) => update({ wakeWord })}
        />
        <label className="flex flex-col gap-2 text-sm">
          <span className="flex justify-between">
            <span>Sensibilidad</span>
            <span className="text-muted-foreground tabular-nums">
              {Math.round(settings.wakeSensitivity * 100)}%
            </span>
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.wakeSensitivity}
            disabled={!settings.wakeWord}
            onChange={(event) =>
              update({ wakeSensitivity: Number(event.target.value) })
            }
            className="accent-foreground disabled:opacity-40"
          />
          <span className="text-xs text-muted-foreground">
            Más alta: acepta más formas de oír «Mayo» (si te cuesta
            despertarlo); más baja: solo el nombre claro (si despierta solo).
          </span>
        </label>
        <Toggle
          label="Detector ligero de «Mayo»"
          hint="Solo transcribe las frases donde suena su nombre: mucho menos trabajo para tu equipo con la tele o una conversación cerca. Apágalo si te cuesta despertarlo."
          checked={settings.wakeModel}
          disabled={!settings.wakeWord}
          onChange={(wakeModel) => update({ wakeModel })}
        />
      </Section>

      <Section
        title="Modelo"
        description="El que responde y actúa por voz. Uno que maneje bien herramientas (Claude, GPT, Gemini) hace lo que le pides; los gratuitos a veces solo conversan."
      >
        <select
          aria-label="Modelo del asistente"
          value={settings.assistantModel}
          onChange={(event) => update({ assistantModel: event.target.value })}
          className="h-10 w-full cursor-pointer rounded-lg bg-background px-3 text-sm outline-none focus:bg-muted"
        >
          <option value="">El predeterminado de tu cuenta</option>
          {brains.map((model) => (
            <option
              key={model.id}
              value={model.id}
            >
              {model.name} · {findProvider(model.source)?.name ?? model.source}
            </option>
          ))}
        </select>
      </Section>

      <AgentSettings
        settings={settings}
        update={update}
        models={brains}
      />

      <ImportAgents />

      <Section
        title="Voz"
        description="El idioma en que le hablas, el micrófono y la voz con la que responde (las mismas de la llamada)."
      >
        <CallOptions />
        <SpeechRate />
      </Section>

      <Section
        title="Transcripción local"
        description="whisper.cpp entiende lo que dices en tu equipo, sin internet ni claves."
      >
        <div
          role="radiogroup"
          aria-label="Modelo de transcripción"
          className="grid gap-2 sm:grid-cols-3"
        >
          {MODELS.map((model) => (
            <button
              key={model.id}
              type="button"
              role="radio"
              aria-checked={settings.whisperModel === model.id}
              onClick={() => update({ whisperModel: model.id })}
              className={cn(
                "flex flex-col gap-0.5 rounded-xl px-3 py-2.5 text-left transition-colors",
                settings.whisperModel === model.id
                  ? "bg-foreground text-background"
                  : "bg-muted/60 hover:bg-muted"
              )}
            >
              <span className="text-sm font-medium">{model.label}</span>
              <span
                className={cn(
                  "text-xs",
                  settings.whisperModel === model.id
                    ? "text-background/70"
                    : "text-muted-foreground"
                )}
              >
                {model.detail}
              </span>
            </button>
          ))}
        </div>
        {nvidia && (
          <Toggle
            label="Usar la tarjeta gráfica"
            hint={`${nvidia}: unas 6 veces más rápido. Descarga unos 285 MB la primera vez. Con ella, «Preciso» responde más rápido que «Equilibrado» en CPU.`}
            checked={settings.whisperGpu}
            onChange={(whisperGpu) => update({ whisperGpu })}
          />
        )}
        <SttLine status={stt} />
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">
            Palabras que debe entender
          </span>
          <span className="text-xs text-muted-foreground">
            Nombres propios, apps, carpetas o términos que usas (uno por línea o
            separados por comas). Las apps instaladas ya se incluyen solas.
          </span>
          <textarea
            defaultValue={settings.vocabulary}
            onBlur={(event) => update({ vocabulary: event.target.value })}
            rows={3}
            maxLength={2000}
            placeholder="Facturas Acme, Figma, Notion, María Fernanda"
            className="resize-y rounded-xl bg-background px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
      </Section>

      <Section
        title="Por su cuenta"
        description="Un resumen hablado al empezar el día (al desbloquear el equipo) y avisos como batería baja."
      >
        <Toggle
          label="Resumen del día y avisos"
          checked={settings.briefing}
          onChange={(briefing) => update({ briefing })}
        />
        <label className="flex items-center justify-between gap-4 text-sm">
          <span>Desde las</span>
          <select
            value={settings.briefingHour}
            disabled={!settings.briefing}
            onChange={(event) =>
              update({ briefingHour: Number(event.target.value) })
            }
            className="h-9 rounded-lg bg-muted/60 px-3 disabled:opacity-40"
          >
            {HOURS.map((hour) => (
              <option
                key={hour}
                value={hour}
              >
                {String(hour).padStart(2, "0")}:00
              </option>
            ))}
          </select>
        </label>
      </Section>

      <Section
        title="Carpeta de trabajo por voz"
        description="Donde el asistente crea y edita archivos sin preguntar cuando se lo pides hablando. Fuera de ella, escribir pide confirmación; borrar siempre la pide (y va a la Papelera)."
      >
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="min-w-0 truncate text-muted-foreground">
            {settings.assistantWorkspace || "Tu carpeta personal"}
          </span>
          <span className="flex shrink-0 gap-2">
            {settings.assistantWorkspace && (
              <button
                type="button"
                onClick={() => update({ assistantWorkspace: "" })}
                className="h-8 rounded-lg px-3 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                Quitar
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                void getDesktop()
                  ?.pickFolder(settings.assistantWorkspace || undefined)
                  .then(
                    (folder) => folder && update({ assistantWorkspace: folder })
                  )
              }
              className="flex h-8 items-center gap-1.5 rounded-lg bg-muted/60 px-3 font-medium transition-colors hover:bg-muted"
            >
              <FolderOpenIcon className="size-3.5" />
              Elegir
            </button>
          </span>
        </div>
      </Section>

      <Section
        title="Píldora y sonidos"
        description="La píldora que aparece mientras te escucha, piensa y habla, y los sonidos cortos al despertar."
      >
        <Toggle
          label="Mostrar la píldora"
          checked={settings.hud}
          onChange={(hud) => update({ hud })}
        />
        <Choice
          label="Dónde aparece"
          value={settings.hudPosition}
          disabled={!settings.hud}
          options={[
            { value: "bottom", label: "Abajo al centro" },
            { value: "top", label: "Arriba al centro" }
          ]}
          onChange={(hudPosition) => update({ hudPosition })}
        />
        <Toggle
          label="Sonidos al despertar y al entender"
          checked={settings.earcons}
          onChange={(earcons) => update({ earcons })}
        />
      </Section>

      <Section
        title="Tiempos de escucha"
        description="Cuánto espera a que hables después de despertarlo, y cuánto sigue escuchando tras responder por si continúas (sin decir «Mayo»)."
      >
        <Choice
          label="Espera a que hables"
          value={String(settings.listenSeconds)}
          options={[4, 6, 8, 10, 15].map((seconds) => ({
            value: String(seconds),
            label: `${seconds} s`
          }))}
          onChange={(value) => update({ listenSeconds: Number(value) })}
        />
        <Choice
          label="Sigue escuchando tras responder"
          value={String(settings.followUpSeconds)}
          options={[0, 4, 8, 12, 20].map((seconds) => ({
            value: String(seconds),
            label: seconds ? `${seconds} s` : "No"
          }))}
          onChange={(value) => update({ followUpSeconds: Number(value) })}
        />
      </Section>

      <Section
        title="Servidores MCP locales"
        description="Programas de este equipo que May-O usa como conectores (en el chat y por voz), como el acceso a tus archivos. Necesitan Node.js o Python según el servidor."
      >
        <LocalServers />
      </Section>

      <Section
        title="Skills de GitHub para Work"
        description="Skills del formato de agentskills.io (una carpeta con SKILL.md) que quedan en este equipo para Work y el asistente de voz. Se revisan antes de instalar. Las de tu cuenta, para el chat, se instalan en Extensiones → Habilidades."
      >
        <WorkHubSkills />
      </Section>

      <Section
        title="Rutinas"
        description="Una frase que hace varias cosas seguidas: «modo trabajo», «buenos días»…"
      >
        <RoutinesEditor />
      </Section>

      <Link
        href={SITE.routes.pulse}
        className="flex items-center gap-2 self-start rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-muted"
      >
        <ActivityIcon className="size-4" />
        Ver Pulso, las métricas de tu asistente
      </Link>
    </>
  )
}

/** La tarjeta NVIDIA del equipo, si hay (para ofrecer la GPU). */
function useNvidia() {
  const [nvidia, setNvidia] = useState<string | null>(null)
  useEffect(() => {
    void getDesktop()
      ?.getInfo()
      .then((info) => setNvidia(info.nvidia))
      .catch(() => undefined)
  }, [])
  return nvidia
}

const RATES = [
  { value: "0.85", label: "Despacio" },
  { value: "1", label: "Normal" },
  { value: "1.15", label: "Rápido" },
  { value: "1.3", label: "Muy rápido" }
]

/** La velocidad de la voz (también «Mayo, más despacio» / «más rápido»). */
function SpeechRate() {
  const [rate, setRate] = useState(() => {
    const current = speechRate()
    return RATES.reduce((best, item) =>
      Math.abs(Number(item.value) - current) <
      Math.abs(Number(best.value) - current)
        ? item
        : best
    ).value
  })
  return (
    <Choice
      label="Velocidad de la voz"
      value={rate}
      options={RATES}
      onChange={(value) => {
        setSpeechRate(Number(value))
        setRate(value)
      }}
    />
  )
}

function SttLine({ status }: { status: SttStatus | null }) {
  if (!status) return null
  const text =
    status.state === "ready"
      ? status.gpu
        ? "Listo para entenderte, con la tarjeta gráfica."
        : "Listo para entenderte."
      : status.state === "starting"
        ? "Arrancando el motor de voz…"
        : status.state === "downloading"
          ? `Descargando el modelo… ${Math.round(status.progress * 100)}%`
          : status.state === "error"
            ? status.message
            : "Se prepara la primera vez que le hables."

  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span
        className={cn(
          status.state === "error"
            ? "text-destructive"
            : "text-muted-foreground"
        )}
      >
        {text}
      </span>
      {(status.state === "idle" || status.state === "error") && (
        <button
          type="button"
          onClick={() =>
            void getDesktop()
              ?.warmStt()
              .catch(() => {})
          }
          className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-muted/60 px-3 font-medium transition-colors hover:bg-muted"
        >
          <DownloadIcon className="size-3.5" />
          Preparar ahora
        </button>
      )}
    </div>
  )
}
