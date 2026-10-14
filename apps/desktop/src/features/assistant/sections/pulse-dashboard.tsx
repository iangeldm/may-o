"use client"

import { type ReactNode, useState } from "react"
import { ActivityIcon } from "lucide-react"
import { PageBar } from "@/components/page-bar"
import { SITE } from "@/config/site"
import { useFrame } from "@/features/shell"
import { formatMs, plural } from "@/libs/format"
import { cn } from "@/libs/utils"
import { STAGES } from "../libs/hud-copy"
import type { Pulse } from "../libs/pulse"

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]
// Escalón del mapa de calor: el azul del orbe con más o menos tinta.
const HEAT_STEPS = [0, 0.18, 0.36, 0.58, 0.82]

/**
 * /pulse: las métricas propias del asistente de voz. Nada de "mensajes
 * enviados": qué tan rápido reacciona, cuánto tiempo te devuelve, cuánto
 * resuelve actuando, qué tan fino oye y a qué ritmo le hablas.
 */
export function PulseDashboard({ pulse }: { pulse: Pulse }) {
  // Va dentro del marco de Work (app/(chat)/pulse/page.tsx).
  const frame = useFrame()
  return (
    <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
      <PageBar
        onOpenSidebar={frame.openSidebar}
        title="Pulso"
      />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-4 pb-12 md:px-6 md:pt-8">
        <header>
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-5xl">
            Pulso
          </h1>
          <p className="mt-2 max-w-xl text-muted-foreground">
            Cómo trabaja tu asistente de voz en los últimos{" "}
            {SITE.assistant.pulseDays} días.
          </p>
        </header>

        {pulse.turns === 0 ? (
          <Empty />
        ) : (
          <>
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Tile
                label="Reflejo"
                value={formatMs(pulse.reflex.p50)}
                detail={`De tu última palabra a su primera. 9 de cada 10 en menos de ${formatMs(pulse.reflex.p90)}.`}
              />
              <Tile
                label="Tiempo devuelto"
                value={formatMinutes(pulse.minutesReturned)}
                detail="Lo que habrías tardado tú buscando, abriendo y escribiendo."
              />
              <Tile
                label="Autonomía"
                value={
                  pulse.autonomy === null
                    ? "—"
                    : `${Math.round(pulse.autonomy * 100)}%`
                }
                detail={`De lo que pediste, lo que resolvió actuando. ${pulse.actionsOk} ${plural(pulse.actionsOk, "acción", "acciones")} hechas.`}
              />
              <Tile
                label="Racha"
                value={`${pulse.streakDays} ${plural(pulse.streakDays, "día", "días")}`}
                detail={`Seguidos hablándole. ${pulse.activeDays} ${plural(pulse.activeDays, "día activo", "días activos")} en total.`}
              />
            </section>

            <section className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
              <Card
                title="Turnos por día"
                description="Cada barra es un día; pasa el puntero para ver su reflejo."
              >
                <DailyBars daily={pulse.daily} />
              </Card>
              <Card
                title="En qué se va el reflejo"
                description="Mediana de cada parte: entenderte (whisper), pensar (el modelo) y empezar a hablar."
              >
                <ReflexSplit pulse={pulse} />
              </Card>
            </section>

            <section className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
              <Card
                title="Ritmo"
                description="Cuándo le hablas: días de la semana por hora del día."
              >
                <Heatmap heat={pulse.heat} />
              </Card>
              <Card
                title="Oído fino"
                description="Qué tan bien distingue cuándo le hablas a él."
              >
                <dl className="grid grid-cols-2 gap-4">
                  <Stat
                    label="Despertares sin pedido"
                    value={pulse.falseWakes}
                  />
                  <Stat
                    label="Cancelados"
                    value={pulse.cancelled}
                  />
                  <Stat
                    label="Turnos respondidos"
                    value={pulse.answered}
                  />
                  <Stat
                    label="Acciones fallidas"
                    value={pulse.actionsFailed}
                  />
                </dl>
                {pulse.falseWakes > pulse.answered * 0.2 && (
                  <p className="mt-4 text-sm text-muted-foreground">
                    Despierta de más: baja la sensibilidad en Configuración →
                    Asistente.
                  </p>
                )}
              </Card>
            </section>

            <section className="grid gap-3 md:grid-cols-2">
              <Card title="Lo que más hace">
                <RankList
                  items={pulse.topTools.map((item) => ({
                    label: toolName(item.name),
                    count: item.count
                  }))}
                  empty="Todavía no ha usado herramientas."
                />
              </Card>
              <Card title="Lo que más le pides">
                <RankList
                  items={pulse.topPhrases.map((item) => ({
                    label: `«${item.phrase}…»`,
                    count: item.count
                  }))}
                  empty="Aún no hay frases repetidas."
                />
              </Card>
            </section>
          </>
        )}
      </div>
    </main>
  )
}

function Empty() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[28px] bg-sidebar px-6 py-16 text-center">
      <ActivityIcon className="size-8 text-orb" />
      <p className="font-heading text-xl font-semibold tracking-tight">
        Aún no hay pulso
      </p>
      <p className="max-w-md text-sm text-muted-foreground">
        Dile «{SITE.assistant.wakePhrase}» o pulsa Ctrl+Alt+Espacio desde
        cualquier app. Cada vez que le hables, aquí verás qué tan rápido
        responde y cuánto tiempo te ahorra.
      </p>
    </div>
  )
}

function Tile({
  label,
  value,
  detail
}: {
  label: string
  value: string
  detail: string
}) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-sidebar p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
        {value}
      </p>
      <p className="text-xs text-muted-foreground">{detail}</p>
    </div>
  )
}

function Card({
  title,
  description,
  children
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-2xl bg-sidebar p-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      {description && (
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      )}
      <div className="mt-4 min-w-0">{children}</div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-heading text-2xl font-semibold tabular-nums">
        {value}
      </dd>
    </div>
  )
}

/** Barras finas por día, con su propio tooltip al pasar el puntero. */
function DailyBars({ daily }: { daily: Pulse["daily"] }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...daily.map((day) => day.turns))
  const active = hover === null ? null : daily[hover]

  return (
    <div>
      <div className="mb-2 h-5 text-xs text-muted-foreground tabular-nums">
        {active ? (
          <span>
            <span className="text-foreground">{formatDay(active.day)}</span> ·{" "}
            {active.turns} {plural(active.turns, "turno", "turnos")} · reflejo{" "}
            {formatMs(active.reflex)}
          </span>
        ) : (
          <span>Máximo: {max} en un día</span>
        )}
      </div>
      <div
        className="flex h-36 items-end gap-0.5"
        onMouseLeave={() => setHover(null)}
      >
        {daily.map((day, index) => (
          <div
            key={day.day}
            onMouseEnter={() => setHover(index)}
            className="flex h-full flex-1 items-end"
            aria-label={`${formatDay(day.day)}: ${day.turns} turnos`}
          >
            <div
              style={{ height: `${(day.turns / max) * 100}%` }}
              className={cn(
                "w-full rounded-t-[4px] bg-orb transition-opacity",
                day.turns === 0 && "h-0.5! bg-muted-foreground/20",
                hover !== null && hover !== index && "opacity-40"
              )}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
        <span>{formatDay(daily[0]?.day ?? "")}</span>
        <span>Hoy</span>
      </div>
    </div>
  )
}

/** Una sola barra partida en oído, mente y voz (con su número debajo). */
function ReflexSplit({ pulse }: { pulse: Pulse }) {
  const parts = STAGES.map((stage) => ({
    ...stage,
    ms: pulse.reflex[stage.key as "understand" | "think" | "voice"] ?? 0
  }))
  const total = parts.reduce((sum, part) => sum + part.ms, 0)
  if (total === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Aún sin respuestas medidas.
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full">
        {parts.map((part, index) => (
          <span
            key={part.key}
            title={`${part.label}: ${formatMs(part.ms)}`}
            style={{
              flexGrow: Math.max(part.ms, total * 0.04),
              opacity: 1 - index * 0.3
            }}
            className="h-full bg-orb"
          />
        ))}
      </div>
      <dl className="grid grid-cols-3 gap-3">
        {parts.map((part, index) => (
          <div key={part.key}>
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span
                aria-hidden
                style={{ opacity: 1 - index * 0.3 }}
                className="size-2 rounded-full bg-orb"
              />
              {part.label}
            </dt>
            <dd className="mt-0.5 font-heading text-xl font-semibold tabular-nums">
              {formatMs(part.ms)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** Días × horas, un solo azul de claro a oscuro. */
function Heatmap({ heat }: { heat: number[][] }) {
  const [hover, setHover] = useState<{ day: number; hour: number } | null>(null)
  const max = Math.max(1, ...heat.flat())
  const step = (count: number) =>
    count === 0 ? 0 : HEAT_STEPS[Math.min(4, Math.ceil((count / max) * 4))]

  return (
    <div>
      <div className="mb-2 h-5 text-xs text-muted-foreground tabular-nums">
        {hover ? (
          <span>
            <span className="text-foreground">
              {WEEKDAYS[hover.day]} {String(hover.hour).padStart(2, "0")}:00
            </span>{" "}
            · {heat[hover.day][hover.hour]}{" "}
            {plural(heat[hover.day][hover.hour], "turno", "turnos")}
          </span>
        ) : (
          <span>Pasa el puntero por una hora.</span>
        )}
      </div>
      <div
        className="grid grid-cols-[2.25rem_repeat(24,minmax(0,1fr))] gap-0.5"
        onMouseLeave={() => setHover(null)}
      >
        {heat.map((hours, day) => (
          <div
            key={day}
            className="contents"
          >
            <span className="self-center text-[11px] text-muted-foreground">
              {WEEKDAYS[day]}
            </span>
            {hours.map((count, hour) => (
              <span
                key={hour}
                onMouseEnter={() => setHover({ day, hour })}
                aria-label={`${WEEKDAYS[day]} ${hour}:00, ${count} turnos`}
                className={cn(
                  "aspect-square rounded-[3px]",
                  count === 0 && "bg-muted-foreground/10",
                  hover?.day === day &&
                    hover.hour === hour &&
                    "ring-2 ring-foreground"
                )}
                style={
                  count > 0
                    ? {
                        background: `color-mix(in oklab, var(--color-orb) ${step(count) * 100}%, transparent)`
                      }
                    : undefined
                }
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-[2.25rem_1fr] text-[11px] text-muted-foreground">
        <span />
        <span className="flex justify-between">
          <span>00</span>
          <span>06</span>
          <span>12</span>
          <span>18</span>
          <span>23</span>
        </span>
      </div>
    </div>
  )
}

function RankList({
  items,
  empty
}: {
  items: { label: string; count: number }[]
  empty: string
}) {
  if (items.length === 0)
    return <p className="text-sm text-muted-foreground">{empty}</p>
  const max = items[0].count
  return (
    <ol className="flex flex-col gap-2.5">
      {items.map((item) => (
        <li
          key={item.label}
          className="flex flex-col gap-1"
        >
          <span className="flex justify-between gap-3 text-sm">
            <span className="truncate">{item.label}</span>
            <span className="text-muted-foreground tabular-nums">
              {item.count}
            </span>
          </span>
          <span className="h-1.5 rounded-full bg-muted-foreground/10">
            <span
              style={{ width: `${(item.count / max) * 100}%` }}
              className="block h-full rounded-full bg-orb"
            />
          </span>
        </li>
      ))}
    </ol>
  )
}

const TOOL_NAMES: Record<string, string> = {
  pc_open_app: "Abrir apps",
  pc_find_apps: "Buscar apps",
  pc_open_url: "Abrir páginas",
  pc_open_path: "Abrir carpetas",
  pc_search_files: "Buscar archivos",
  pc_media: "Música y volumen",
  pc_set_volume: "Volumen",
  pc_system_info: "Estado del equipo",
  pc_clipboard_read: "Leer portapapeles",
  pc_clipboard_write: "Copiar texto",
  pc_screenshot: "Capturas",
  pc_timer: "Temporizadores",
  pc_reminder: "Recordatorios",
  pc_list_reminders: "Ver recordatorios",
  pc_lock: "Bloquear equipo",
  read_url: "Leer páginas",
  current_datetime: "Fecha y hora",
  load_skill: "Skills",
  read_skill_file: "Guías de skills",
  skill_search: "Buscar skills"
}

function toolName(name: string) {
  if (TOOL_NAMES[name]) return TOOL_NAMES[name]
  const [connection, tool] = name.split("__")
  return tool ? `${connection} · ${tool}` : name
}

function formatMinutes(minutes: number) {
  if (minutes < 60) return `${minutes} min`
  return `${(minutes / 60).toFixed(1)} h`
}

function formatDay(day: string) {
  if (!day) return ""
  const [year, month, date] = day.split("-").map(Number)
  return new Date(year, month - 1, date).toLocaleDateString("es-CO", {
    day: "numeric",
    month: "short"
  })
}
