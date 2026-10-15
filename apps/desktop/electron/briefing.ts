import { powerMonitor } from "electron"
import { dueRoutines } from "../src/features/assistant/libs/voice-modes"
import type { AssistantCommand } from "../src/features/desktop/types"
import type { SettingsStore } from "./settings"

/*
 * Lo que el asistente dice sin que se lo pidan (opt-in en ajustes):
 *
 * - El resumen del día: una vez al día, al desbloquear el equipo, al volver de
 *   suspensión o al abrir May-O, desde la hora elegida.
 * - Batería baja: un aviso hablado al bajar del 15% sin cargador.
 * - Rutinas por contexto: las que corren solas al desbloquear dentro de su
 *   franja (`routineTriggers`), una vez al día cada una.
 */

const LOW_BATTERY = 15
const CHECK_EVERY_MS = 5 * 60_000

interface BriefingOptions {
  settings: SettingsStore
  command: (command: AssistantCommand) => void
  /** El porcentaje de batería (null sin batería). */
  battery: () => Promise<number | null>
}

export function startBriefings({
  settings,
  command,
  battery
}: BriefingOptions) {
  let warnedBattery = false

  function maybeBrief() {
    const current = settings.get()
    if (!current.briefing) return
    const now = new Date()
    const today = localDay(now)
    if (current.briefingDay === today || now.getHours() < current.briefingHour)
      return
    settings.set({ briefingDay: today })
    command({ type: "briefing" })
  }

  function maybeRoutines() {
    const current = settings.get()
    const now = new Date()
    const due = dueRoutines(
      current.routineTriggers ?? {},
      current.routineTriggerDays ?? {},
      now
    )
    if (due.length === 0) return
    const today = localDay(now)
    settings.set({
      routineTriggerDays: {
        ...current.routineTriggerDays,
        ...Object.fromEntries(due.map((id) => [id, today]))
      }
    })
    // De a una: el asistente no corre una mientras habla la otra.
    due.forEach((id, index) =>
      setTimeout(() => command({ type: "routine", id }), index * 20_000)
    )
  }

  function onReturn() {
    maybeBrief()
    // Después del resumen (si hubo), para no hablar encima.
    setTimeout(maybeRoutines, 3000)
  }

  async function checkBattery() {
    if (!settings.get().briefing || !powerMonitor.isOnBatteryPower()) {
      warnedBattery = false
      return
    }
    const level = await battery()
    if (level === null || level > LOW_BATTERY) {
      warnedBattery = false
      return
    }
    if (warnedBattery) return
    warnedBattery = true
    command({
      type: "say",
      text: `Te queda ${level}% de batería. Conecta el cargador cuando puedas.`
    })
  }

  powerMonitor.on("unlock-screen", onReturn)
  powerMonitor.on("resume", onReturn)
  powerMonitor.on("on-battery", () => void checkBattery())
  setInterval(() => void checkBattery(), CHECK_EVERY_MS)
  // Al abrir May-O (p. ej. al iniciar sesión), cuando el asistente ya cargó.
  setTimeout(onReturn, 15_000)
}

/** AAAA-MM-DD en la hora local. */
function localDay(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
