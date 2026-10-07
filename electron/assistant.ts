import { BrowserWindow, screen } from "electron"
import type {
  AssistantCommand,
  AssistantHudState,
  HudPosition
} from "../src/features/desktop/types"
import { type Hotkey, createHotkey } from "./hotkeys"

/*
 * El asistente de voz en segundo plano:
 *
 * - Una ventana escondida (/assistant) con el micrófono, la palabra de
 *   activación, whisper y la conversación. Sin estrangular en segundo plano:
 *   tiene que oír aunque no se vea.
 * - El HUD (/hud): una píldora pequeña abajo al centro, encima de todo, que
 *   deja pasar los clics salvo sobre sus botones. Aparece al despertar y se
 *   va sola unos segundos después de terminar.
 * - Un atajo global para hablarle sin decir la palabra.
 */

const HOTKEYS = ["CommandOrControl+Alt+Space", "CommandOrControl+Shift+J"]
// La píldora mide 40px; la ventana deja aire para su sombra.
const HUD = { width: 460, height: 72, bottom: 20 }
// Tras terminar, el HUD sigue unos segundos (para leer la respuesta).
const HUD_LINGER_MS = 4000

interface AssistantOptions {
  url: string
  hudUrl: string
  preload: string
  material: string
  /** El estado cambió (para la bandeja). */
  onState: (state: AssistantHudState) => void
  /** El atajo elegido en Configuración ("" = el automático). */
  hotkey: string
  /** Si la píldora se ve y dónde (Configuración → Asistente). */
  hud: () => { enabled: boolean; position: HudPosition }
}

export interface Assistant {
  /** Su atajo global (se puede cambiar). */
  hotkey: Hotkey
  command: (command: AssistantCommand) => void
  /** Lo que reporta la ventana del asistente. */
  report: (state: AssistantHudState) => void
  /** El volumen de las voces, de la ventana del asistente al HUD. */
  levels: (levels: unknown) => void
  setHudInteractive: (interactive: boolean) => void
  state: () => AssistantHudState | null
  windows: () => BrowserWindow[]
  /** Vuelve a cargar (p. ej. tras iniciar sesión o cambiar el modelo). */
  reload: () => void
}

export function createAssistant({
  url,
  hudUrl,
  preload,
  material,
  onState,
  hotkey,
  hud: hudSettings
}: AssistantOptions): Assistant {
  const webPreferences = {
    preload,
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    backgroundThrottling: false,
    // Habla y suena sin que nadie haga clic (no hay nadie: está escondida).
    autoplayPolicy: "no-user-gesture-required" as const,
    additionalArguments: [`--mayo-material=${material}`]
  }

  const host = new BrowserWindow({
    show: false,
    width: 400,
    height: 300,
    skipTaskbar: true,
    webPreferences
  })
  // Una página escondida no puede reproducir audio sin un gesto: se permite.
  host.webContents.setAudioMuted(false)
  void host.loadURL(url)

  const hud = new BrowserWindow({
    width: HUD.width,
    height: HUD.height,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    webPreferences
  })
  hud.setAlwaysOnTop(true, "screen-saver")
  hud.setIgnoreMouseEvents(true, { forward: true })
  hud.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  void hud.loadURL(hudUrl)

  let current: AssistantHudState | null = null
  let hideTimer: ReturnType<typeof setTimeout> | undefined

  function placeHud() {
    const { workArea } = screen.getDisplayNearestPoint(
      screen.getCursorScreenPoint()
    )
    const top = hudSettings().position === "top"
    hud.setBounds({
      x: Math.round(workArea.x + (workArea.width - HUD.width) / 2),
      y: Math.round(
        top
          ? workArea.y + HUD.bottom
          : workArea.y + workArea.height - HUD.height - HUD.bottom
      ),
      width: HUD.width,
      height: HUD.height
    })
  }

  function report(state: AssistantHudState) {
    const wasActive = current && isActive(current.phase)
    current = state
    onState(state)
    if (!hud.isDestroyed()) hud.webContents.send("assistant:state", state)

    clearTimeout(hideTimer)
    const show =
      hudSettings().enabled &&
      (isActive(state.phase) || state.phase === "error")
    if (show && !hud.isVisible()) {
      placeHud()
      hud.showInactive()
    }
    if (!isActive(state.phase) && (wasActive || state.phase === "error")) {
      hideTimer = setTimeout(() => hud.hide(), HUD_LINGER_MS)
    }
  }

  function command(value: AssistantCommand) {
    if (!host.isDestroyed()) host.webContents.send("assistant:command", value)
  }

  return {
    hotkey: createHotkey(HOTKEYS, hotkey, () =>
      command({ type: "wake", source: "hotkey" })
    ),
    command,
    report,
    levels(value) {
      if (!hud.isDestroyed() && hud.isVisible()) {
        hud.webContents.send("assistant:levels", value)
      }
    },
    setHudInteractive(interactive) {
      hud.setIgnoreMouseEvents(!interactive, { forward: true })
    },
    state: () => current,
    windows: () => [host, hud],
    reload: () => {
      host.webContents.reload()
      hud.webContents.reload()
    }
  }
}

function isActive(phase: AssistantHudState["phase"]) {
  return phase !== "off" && phase !== "armed" && phase !== "error"
}
