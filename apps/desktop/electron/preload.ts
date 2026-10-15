import { contextBridge, ipcRenderer } from "electron"
import type {
  AssistantCommand,
  AssistantHudState,
  DesktopSettings,
  MayoDesktop,
  SttStatus,
  TtsStatus
} from "../src/features/desktop/types"

/*
 * Lo único que la página ve de Electron: que corre en el escritorio, en qué
 * sistema y con qué material, y unos pocos mensajes con nombre fijo (tema,
 * modo compacto, invocador rápido, voz local, asistente y acciones del
 * computador). Sin Node ni IPC abiertos (contextIsolation + sandbox). La forma
 * está en src/features/desktop/types.ts; el proceso principal valida todo.
 */

// La ventana principal pregunta el de ahora: sin Mica si el tema no es el de Windows.
const material =
  ipcRenderer.sendSync("material:get") ??
  process.argv
    .find((arg) => arg.startsWith("--mayo-material="))
    ?.split("=")[1] ??
  "none"

// Cambia al elegir otro tema; los estilos de Mica cuelgan de data-material.
ipcRenderer.on("material", (_event, value: unknown) => {
  if (value === "mica" || value === "none")
    document.documentElement.dataset.material = value
})

/** Escucha un mensaje de la ventana; devuelve cómo dejar de escucharlo. */
function on<T>(channel: string, callback: (value: T) => void) {
  const listener = (_event: unknown, value: T) => callback(value)
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

const desktop: MayoDesktop = {
  isDesktop: true,
  platform: process.platform as MayoDesktop["platform"],
  material: material === "mica" ? "mica" : "none",
  setTheme: (theme) => ipcRenderer.send("theme", theme),
  toggleCompact: () => ipcRenderer.send("compact:toggle"),
  onCompactChange: (callback) => {
    const stop = on("compact", callback)
    ipcRenderer.send("compact:sync")
    return stop
  },
  onAsk: (callback) => on("ask", callback),
  onNewChat: (callback) => on("new-chat", callback),
  ask: (text) => ipcRenderer.send("quick:ask", text),
  closeQuick: () => ipcRenderer.send("quick:close"),
  onQuickShown: (callback) => on("quick:shown", callback),

  transcribe: (wav, language, prompt, purpose) =>
    ipcRenderer.invoke("stt:transcribe", wav, language, prompt, purpose),
  sttStatus: () => ipcRenderer.invoke("stt:status"),
  onSttStatus: (callback) => on<SttStatus>("stt:status", callback),
  warmStt: () => ipcRenderer.invoke("stt:warm"),
  synthesize: (text, voice) => ipcRenderer.invoke("tts:speak", text, voice),
  ttsStatus: () => ipcRenderer.invoke("tts:status"),
  onTtsStatus: (callback) => on<TtsStatus>("tts:status", callback),

  setHotkey: (name, accelerator) =>
    ipcRenderer.invoke("hotkey:set", name, accelerator),
  getInfo: () => ipcRenderer.invoke("app:info"),
  openDataFolder: (which) => ipcRenderer.send("app:open-folder", which),
  checkForUpdates: () => ipcRenderer.invoke("app:check-updates"),
  runDoctor: () => ipcRenderer.invoke("app:doctor"),
  copyDoctor: () => ipcRenderer.invoke("app:copy-doctor"),
  listLocalKeys: () => ipcRenderer.invoke("localkeys:list"),
  saveLocalKey: (input) => ipcRenderer.invoke("localkeys:save", input),
  removeLocalKey: (provider) =>
    ipcRenderer.invoke("localkeys:remove", provider),
  getRemoteInstance: () => ipcRenderer.invoke("remote:get"),
  saveRemoteInstance: (input) => ipcRenderer.invoke("remote:save", input),
  removeRemoteInstance: () => ipcRenderer.invoke("remote:remove"),
  whatsNew: () => ipcRenderer.invoke("app:whats-new"),
  bootAction: (action) => ipcRenderer.send("boot:action", action),
  getSettings: () => ipcRenderer.invoke("settings:get"),
  setSettings: (patch) => ipcRenderer.invoke("settings:set", patch),
  onSettings: (callback) => on<DesktopSettings>("settings", callback),

  reportAssistant: (state) => ipcRenderer.send("assistant:state", state),
  reportLevels: (levels) => ipcRenderer.send("assistant:levels", levels),
  onAssistantLevels: (callback) => on("assistant:levels", callback),
  onAssistantState: (callback) =>
    on<AssistantHudState>("assistant:state", callback),
  onAssistantCommand: (callback) =>
    on<AssistantCommand>("assistant:command", callback),
  wakeAssistant: () => ipcRenderer.send("assistant:wake"),
  sleepAssistant: () => ipcRenderer.send("assistant:sleep"),
  resetAssistant: () => ipcRenderer.send("assistant:reset"),
  appNames: () => ipcRenderer.invoke("apps:names"),
  setHudInteractive: (interactive) =>
    ipcRenderer.send("hud:interactive", interactive),
  openInMain: (route) => ipcRenderer.send("main:open", route),

  runAction: (name, input) => ipcRenderer.invoke("action:run", name, input),
  pickFolder: (start) => ipcRenderer.invoke("dialog:pickFolder", start),
  openInApps: () => ipcRenderer.invoke("openin:list"),
  openIn: (appId, folder) => ipcRenderer.invoke("openin:open", appId, folder),
  openBrowser: (url) => ipcRenderer.invoke("browser:open", url),

  terminal: {
    create: (input) => ipcRenderer.invoke("terminal:create", input),
    write: (id, data) => ipcRenderer.send("terminal:write", id, data),
    resize: (id, cols, rows) =>
      ipcRenderer.send("terminal:resize", id, cols, rows),
    kill: (id) => ipcRenderer.invoke("terminal:kill", id),
    list: (cwd) => ipcRenderer.invoke("terminal:list", cwd),
    output: (id) => ipcRenderer.invoke("terminal:output", id),
    onData: (callback) => on("terminal:data", callback),
    onExit: (callback) => on("terminal:exit", callback)
  }
}

contextBridge.exposeInMainWorld("mayoDesktop", desktop)
