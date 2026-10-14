import { Menu, Tray, app, nativeImage } from "electron"
import path from "node:path"
import type { AssistantPhase } from "../src/features/desktop/types"

/*
 * El ícono de la bandeja: May-O sigue ahí al cerrar la ventana, lista para el
 * invocador rápido. Salir de verdad es desde aquí.
 */

// Lo que dice la bandeja (al pasar el mouse) según lo que hace el asistente.
const PHASE_TIPS: Partial<Record<AssistantPhase, string>> = {
  armed: "atento a «Mayo»",
  listening: "te escucha",
  transcribing: "entendiendo…",
  thinking: "pensando…",
  speaking: "hablando",
  confirming: "espera tu confirmación"
}

interface TrayActions {
  /** El atajo del invocador, para mostrarlo en el menú ("" si no hay). */
  accelerator: () => string
  /** El atajo para hablarle al asistente ("" si no hay). */
  assistantAccelerator: () => string
  assistantPhase: () => AssistantPhase
  wakeWord: () => boolean
  toggleWakeWord: () => void
  talk: () => void
  isCompact: () => boolean
  open: () => void
  ask: () => void
  newChat: () => void
  toggleCompact: () => void
  quit: () => void
}

export interface AppTray {
  /** Vuelve a dibujar el menú (p. ej. al cambiar el modo compacto). */
  refresh: () => void
  /** Avisa una vez que la app sigue en la bandeja. */
  notify: (title: string, content: string) => void
}

export function createTray(actions: TrayActions): AppTray {
  const tray = new Tray(trayIcon())
  tray.setToolTip(app.getName())
  tray.on("click", actions.open)

  function refresh() {
    // Siempre a la vista si el micrófono está abierto (privacidad).
    const tip = PHASE_TIPS[actions.assistantPhase()]
    tray.setToolTip(tip ? `${app.getName()} · ${tip}` : app.getName())
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "Abrir May-O", click: actions.open },
        {
          label: "Hablar con May-O",
          accelerator: actions.assistantAccelerator() || undefined,
          registerAccelerator: false,
          click: actions.talk
        },
        {
          label: "Escuchar «Hey Mayo»",
          type: "checkbox",
          checked: actions.wakeWord(),
          click: actions.toggleWakeWord
        },
        {
          label: "Preguntar rápido",
          // Solo para mostrarlo: el atajo global ya lo registró quick.ts.
          accelerator: actions.accelerator() || undefined,
          registerAccelerator: false,
          click: actions.ask
        },
        { label: "Nueva conversación", click: actions.newChat },
        { type: "separator" },
        {
          label: "Modo compacto",
          type: "checkbox",
          checked: actions.isCompact(),
          click: actions.toggleCompact
        },
        { type: "separator" },
        { label: "Salir de May-O", click: actions.quit }
      ])
    )
  }
  refresh()

  return {
    refresh,
    notify: (title, content) => {
      if (process.platform === "win32") {
        tray.displayBalloon({ title, content, iconType: "none" })
      }
    }
  }
}

/** El ícono de la app (build/icon.png; empaquetada, en resources/). */
function trayIcon() {
  const file = app.isPackaged
    ? path.join(process.resourcesPath, "icon.png")
    : path.join(app.getAppPath(), "build", "icon.png")
  const size = process.platform === "darwin" ? 18 : 32
  return nativeImage
    .createFromPath(file)
    .resize({ width: size, height: size, quality: "best" })
}
