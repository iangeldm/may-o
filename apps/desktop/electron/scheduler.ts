import { Notification, session } from "electron"
import type { AssistantCommand } from "../src/features/desktop/types"
import type { SettingsStore } from "./settings"

/*
 * Los trabajos programados del agente («cada lunes a las 8 resúmeme mis
 * correos»): cada minuto, mientras May-O está abierta o en la bandeja, le pide
 * al servidor local que corra los que tocan (POST /api/work/jobs, con la
 * sesión de la ventana). El servidor decide cuáles vencieron; aquí solo se
 * avisa: notificación de Windows o en voz. Si el agente respondió [SILENT],
 * no llega nada.
 */

const TICK_MS = 60_000
const FIRST_TICK_MS = 3 * 60_000

interface Outcome {
  title: string
  text: string
  deliver: "notify" | "voice" | "none"
  status: "ok" | "silent" | "error"
}

interface SchedulerOptions {
  origin: string
  settings: SettingsStore
  command: (command: AssistantCommand) => void
  /** Al tocar la notificación: abre la conversación del trabajo. */
  open: (path: string) => void
}

export function startScheduler({
  origin,
  settings,
  command,
  open
}: SchedulerOptions) {
  let running = false

  async function tick() {
    if (running || !settings.get().jobs) return
    running = true
    try {
      const cookies = await session.defaultSession.cookies.get({ url: origin })
      if (cookies.length === 0) return
      const response = await fetch(`${origin}/api/work/jobs`, {
        method: "POST",
        headers: {
          Cookie: cookies.map((item) => `${item.name}=${item.value}`).join("; ")
        }
      })
      if (!response.ok) return
      const { outcomes = [] } = (await response.json()) as {
        outcomes?: (Outcome & { path?: string })[]
      }
      for (const outcome of outcomes) deliver(outcome)
    } catch {
      // Sin servidor o sin red: se intenta en el próximo minuto.
    } finally {
      running = false
    }
  }

  function deliver(outcome: Outcome & { path?: string }) {
    if (outcome.status === "silent" || outcome.deliver === "none") return
    const body =
      outcome.status === "error"
        ? `No pude terminarlo: ${outcome.text}`
        : outcome.text
    if (outcome.deliver === "voice") {
      command({ type: "say", text: `${outcome.title}. ${shorten(body, 400)}` })
      return
    }
    if (!Notification.isSupported()) return
    const notification = new Notification({
      title: `May-O · ${outcome.title}`,
      body: shorten(body, 240)
    })
    if (outcome.path) notification.on("click", () => open(outcome.path!))
    notification.show()
  }

  /*
   * Empieza unos minutos después de abrir (y ahí recupera lo que se perdió con
   * el PC apagado): la primera llamada carga todo el motor del agente y, en
   * desarrollo, compilarlo junto con la primera página dejaba la ventana en
   * "Rendering…" al iniciar sesión.
   */
  let timer: ReturnType<typeof setInterval> | undefined
  const start = setTimeout(() => {
    void tick()
    timer = setInterval(() => void tick(), TICK_MS)
  }, FIRST_TICK_MS)
  return () => {
    clearTimeout(start)
    clearInterval(timer)
  }
}

function shorten(text: string, max: number) {
  const line = text.replace(/\s+/g, " ").trim()
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}
