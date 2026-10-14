import { BrowserWindow, screen } from "electron"
import { type Hotkey, createHotkey } from "./hotkeys"

/*
 * El invocador rápido: una ventana flotante con el orbe y un cuadro de texto
 * que aparece con un atajo global desde cualquier app (como llamar a Jarvis).
 * Enter abre la pregunta en una conversación nueva de la ventana principal.
 */

// El atajo preferido; si otra app ya lo usa (p. ej. PowerToys Run), el segundo.
const ACCELERATORS = ["Alt+Space", "CommandOrControl+Shift+Space"]
const WIDTH = 720
const HEIGHT = 360

interface QuickLauncherOptions {
  url: string
  preload: string
  material: string
  /** El atajo elegido en Configuración ("" = el automático). */
  hotkey: string
}

export interface QuickLauncher {
  /** Su atajo global (se puede cambiar). */
  hotkey: Hotkey
  toggle: () => void
  hide: () => void
}

export function createQuickLauncher({
  url,
  preload,
  material,
  hotkey
}: QuickLauncherOptions): QuickLauncher {
  const window = new BrowserWindow({
    width: WIDTH,
    height: HEIGHT,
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
    skipTaskbar: true,
    alwaysOnTop: true,
    webPreferences: {
      preload,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      additionalArguments: [`--mayo-material=${material}`]
    }
  })
  window.setAlwaysOnTop(true, "pop-up-menu")
  // Se esconde al pasar a otra ventana, como un menú.
  window.on("blur", () => window.hide())
  void window.loadURL(url)

  function show() {
    // En la pantalla donde está el puntero, en el tercio de arriba.
    const { workArea } = screen.getDisplayNearestPoint(
      screen.getCursorScreenPoint()
    )
    window.setBounds({
      x: Math.round(workArea.x + (workArea.width - WIDTH) / 2),
      y: Math.round(workArea.y + workArea.height * 0.2),
      width: WIDTH,
      height: HEIGHT
    })
    window.show()
    window.focus()
    window.webContents.send("quick:shown")
  }

  function toggle() {
    if (window.isVisible() && window.isFocused()) window.hide()
    else show()
  }

  return {
    hotkey: createHotkey(ACCELERATORS, hotkey, toggle),
    toggle,
    hide: () => window.hide()
  }
}
