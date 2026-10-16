import {
  BrowserWindow,
  type Rectangle,
  type UtilityProcess,
  app,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  nativeTheme,
  screen,
  session,
  shell,
  utilityProcess
} from "electron"
import { autoUpdater } from "electron-updater"
import { createWriteStream, mkdirSync } from "node:fs"
import { readdir, stat } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { bootFailurePage } from "../src/features/desktop/libs/boot-failure-page"
import { formatDoctorReport } from "../src/features/desktop/libs/doctor-report"
import { type DesktopActions, createActions, readBattery } from "./actions"
import { type Assistant, createAssistant } from "./assistant"
import { startBriefings } from "./briefing"
import { runDoctor, serverLogPath } from "./doctor"
import { createLocalKeys } from "./local-keys"
import { createOpenIn } from "./open-in"
import { type Piper, createPiper } from "./piper"
import { type QuickLauncher, createQuickLauncher } from "./quick"
import { type RemoteInstance, createRemoteInstance } from "./remote-instance"
import { startScheduler } from "./scheduler"
import { type SettingsStore, createSettings } from "./settings"
import { Terminals } from "./terminals"
import { type AppTray, createTray } from "./tray"
import { type Whisper, createWhisper } from "./whisper"
import { handleZoomKeys } from "./zoom"

/*
 * El proceso principal de May-O Desktop.
 *
 * 1. Arranca el servidor de Next (.next/standalone/server.js, empaquetado en
 *    resources/standalone) en 127.0.0.1:47831. En desarrollo ya lo corre
 *    `next dev` en el mismo puerto.
 * 2. Abre la ventana con esa dirección: sin barra de título del sistema (la
 *    barra de arriba de May-O hace de barra de título) y, en Windows 11, con el
 *    material Mica detrás del sidebar.
 * 3. El invocador rápido (atajo global), la bandeja y el modo compacto.
 * 4. Recibe `mayo://` (la vuelta del inicio de sesión con Google) y lo pasa a
 *    la ventana.
 * 5. Busca actualizaciones (GitHub Releases).
 * 6. La voz local: whisper.cpp para transcribir (electron/whisper.ts) y Piper
 *    para leer en voz alta (electron/piper.ts).
 * 7. El asistente de voz en segundo plano, su HUD, las acciones del computador
 *    y los avisos que da solo (assistant.ts, actions.ts, briefing.ts).
 */

const HOST = "127.0.0.1"
const PORT = 47831
const ORIGIN = `http://${HOST}:${PORT}`
const SCHEME = "mayo"
// Lo que puede llegar por mayo:// y la ruta de la app que lo recibe: la vuelta
// de "Entrar con Google" y la del inicio de sesión de un conector.
const DEEP_LINKS: Record<string, string> = {
  "auth/callback": "/auth/callback",
  "mcp-oauth": "/api/mcp/oauth/callback"
}
const PRELOAD = path.join(__dirname, "preload.js")
// La barra de arriba de la app mide 56px (h-14): los botones de la ventana también.
// El modelo que oye «Mayo»: frases cortas, tiene que ser rápido.
const SPOTTER_MODEL = "base-q5_1"
const TITLE_BAR_HEIGHT = 56
// Los colores de los símbolos (minimizar, maximizar, cerrar): la tinta de cada tema.
const SYMBOL_COLOR = { light: "#0a0a0a", dark: "#f2f2f2" }
const NORMAL_MIN_SIZE = { width: 860, height: 600 }
const COMPACT = { width: 440, height: 720, minWidth: 380, minHeight: 520 }
// Mica existe desde Windows 11 22H2 (build 22621).
const MATERIAL =
  process.platform === "win32" && Number(os.release().split(".")[2]) >= 22621
    ? "mica"
    : "none"

let window: BrowserWindow | null = null
// El material que tiene la ventana ahora (applyMaterial lo cambia con el tema).
let appliedMaterial: "mica" | "none" = MATERIAL
let server: UtilityProcess | null = null
// Con qué código terminó el servidor local (null = sigue o nunca arrancó).
let serverExit: number | null = null
let quick: QuickLauncher | null = null
let tray: AppTray | null = null
let settings: SettingsStore | null = null
let whisper: Whisper | null = null
// Solo para oír «Mayo»: el modelo rápido, aparte del que entiende los pedidos.
let spotter: Whisper | null = null
// La voz con la que May-O lee en este equipo (se arranca con la primera frase).
let piper: Piper | null = null
let assistant: Assistant | null = null
let actions: DesktopActions | null = null
// Las claves de IA de este equipo (cifradas) y su puente para el servidor local.
let localKeys: ReturnType<typeof createLocalKeys> | null = null
// Tu servidor propio (mayo serve): su token, cifrado como las claves.
let remote: RemoteInstance | null = null
// «Abrir en…» de Work: busca las apps instaladas la primera vez que se piden.
const openIn = createOpenIn()
// La terminal integrada de Work: sus consolas escriben a la ventana principal.
const terminals = new Terminals(() => window?.webContents ?? null)
// Abierta al iniciar sesión: arranca escondida en la bandeja.
const startHidden = process.argv.includes("--hidden")
// Un mayo:// que llegó antes de que la ventana existiera.
let pendingLink: string | null = null
// Cerrar la ventana la esconde en la bandeja; salir (menú de la bandeja) la cierra.
let quitting = false
// El tamaño normal mientras está en modo compacto (null = no está compacta).
let normalBounds: Rectangle | null = null

// Las pruebas e2e (e2e/) corren con su propia carpeta de datos, sin tocar la tuya
// (y sin chocar con tu May-O abierta: el candado de instancia vive ahí).
if (!app.isPackaged && process.env.MAYO_E2E_USER_DATA) {
  app.setPath("userData", process.env.MAYO_E2E_USER_DATA)
}

// Una sola May-O: la segunda instancia le pasa su mayo:// a la primera.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  registerScheme()
  app.on("second-instance", (_event, argv) => {
    const link = argv.find((arg) => arg.startsWith(`${SCHEME}://`))
    if (link) openLink(link)
    focus()
  })
  // macOS entrega mayo:// por aquí.
  app.on("open-url", (event, link) => {
    event.preventDefault()
    openLink(link)
  })
  // Ctrl + / Ctrl - / Ctrl 0 con cualquier teclado, en todas las ventanas.
  app.on("web-contents-created", (_event, contents) => handleZoomKeys(contents))
  app.whenReady().then(start)
  app.on("activate", focus)
  app.on("before-quit", () => {
    quitting = true
    server?.kill()
    server = null
    whisper?.stop()
    spotter?.stop()
    piper?.stop()
    localKeys?.stopBridge()
    terminals.killAll()
  })
  app.on("will-quit", () => globalShortcut.unregisterAll())
  listenToPage()
}

/** Arranca los dos motores de voz (descarga el modelo si hace falta). */
function warmVoice() {
  void whisper?.warm().catch(() => {})
  void spotter?.warm().catch(() => {})
}

function registerScheme() {
  if (app.isPackaged) {
    app.setAsDefaultProtocolClient(SCHEME)
  } else {
    // En desarrollo Windows abre `electron.exe <carpeta>`.
    app.setAsDefaultProtocolClient(SCHEME, process.execPath, [
      path.resolve(process.argv[1] ?? ".")
    ])
  }
}

async function start() {
  pendingLink =
    process.argv.find((arg) => arg.startsWith(`${SCHEME}://`)) ?? null
  settings = createSettings(BrowserWindow.getAllWindows)
  whisper = createWhisper({
    windows: BrowserWindow.getAllWindows,
    model: settings.get().whisperModel,
    gpu: () => Boolean(settings?.get().whisperGpu)
  })
  piper = createPiper({ windows: BrowserWindow.getAllWindows })
  let gpu = settings.get().whisperGpu
  spotter = createWhisper({
    windows: () => [],
    model: SPOTTER_MODEL,
    threads: 4
  })
  let listening = settings.get().wakeWord
  settings.onChange((next) => {
    whisper?.setModel(next.whisperModel)
    if (next.whisperGpu !== gpu) {
      gpu = next.whisperGpu
      whisper?.restart()
      if (gpu) void whisper?.warm().catch(() => {})
    }
    // Al encender la palabra, los motores se preparan ya (la primera frase no espera).
    if (next.wakeWord && !listening) warmVoice()
    listening = next.wakeWord
    applyLoginItem(next.openAtLogin, next.startHidden)
    if (normalBounds) window?.setAlwaysOnTop(next.compactOnTop, "floating")
    tray?.refresh()
  })
  applyLoginItem(settings.get().openAtLogin, settings.get().startHidden)
  limitPermissions()
  localKeys = createLocalKeys()
  remote = createRemoteInstance()
  // Antes que el servidor: Work puede pedir las claves desde el primer turno.
  await localKeys
    .startBridge({ "/remote": () => remote?.credential() ?? null })
    .catch(() => {})
  if (app.isPackaged) startServer()
  const ready = await waitForServer()
  await createWindow(ready)
  quick = createQuickLauncher({
    url: `${ORIGIN}/quick`,
    preload: PRELOAD,
    material: MATERIAL,
    hotkey: settings.get().quickHotkey
  })
  assistant = createAssistant({
    url: `${ORIGIN}/assistant`,
    hudUrl: `${ORIGIN}/hud`,
    preload: PRELOAD,
    material: MATERIAL,
    onState: () => tray?.refresh(),
    hotkey: settings.get().assistantHotkey,
    hud: () => ({
      enabled: settings?.get().hud ?? true,
      position: settings?.get().hudPosition ?? "bottom"
    })
  })
  actions = createActions({
    say: (text) => assistant?.command({ type: "say", text })
  })
  startBriefings({
    settings,
    command: (command) => assistant?.command(command),
    battery: readBattery
  })
  startScheduler({
    origin: ORIGIN,
    settings,
    command: (command) => assistant?.command(command),
    open: (route) => {
      focus()
      void window?.loadURL(`${ORIGIN}${route}`)
    }
  })
  // El motor de voz se prepara ya si el asistente escucha (la primera frase no espera).
  if (settings.get().wakeWord) warmVoice()
  tray = createTray({
    accelerator: () => quick?.hotkey.current() ?? "",
    assistantAccelerator: () => assistant?.hotkey.current() ?? "",
    assistantPhase: () => assistant?.state()?.phase ?? "off",
    wakeWord: () => Boolean(settings?.get().wakeWord),
    toggleWakeWord: () => settings?.set({ wakeWord: !settings.get().wakeWord }),
    talk: () => assistant?.command({ type: "wake", source: "tray" }),
    isCompact: () => Boolean(normalBounds),
    open: focus,
    ask: () => quick?.toggle(),
    newChat: () => {
      focus()
      window?.webContents.send("new-chat")
    },
    toggleCompact: () => setCompact(!normalBounds),
    quit: () => app.quit()
  })
  // En macOS la app aún no está firmada: Squirrel.Mac no instala la versión
  // nueva, así que allá solo se busca a mano (y se baja de la página).
  if (app.isPackaged && process.platform !== "darwin") {
    autoUpdater.checkForUpdatesAndNotify().catch(() => {})
  }
}

/** El servidor de Next de la app (solo empaquetada). Su salida va a un log. */
function startServer() {
  const dir = path.join(process.resourcesPath, "standalone")
  serverExit = null
  const log = createWriteStream(serverLogPath())
  server = utilityProcess.fork(path.join(dir, "server.js"), [], {
    cwd: dir,
    stdio: "pipe",
    env: {
      ...process.env,
      // Dónde están los ajustes del equipo (p. ej. los servidores MCP locales).
      MAYO_USER_DATA: app.getPath("userData"),
      NODE_ENV: "production",
      HOSTNAME: HOST,
      PORT: String(PORT)
    }
  })
  server.stdout?.pipe(log)
  server.stderr?.pipe(log)
  const current = server
  server.on("exit", (code) => {
    if (server !== current) return
    server = null
    serverExit = code
    // Se cayó con la app abierta: la pantalla de fallo en vez de una página rota.
    if (code !== 0 && !quitting && window) {
      void showBootFailure("El servidor local de May-O se detuvo.")
    }
  })
}

/** Espera a que el servidor responda (hasta 60 s). `false` si nunca respondió. */
async function waitForServer(): Promise<boolean> {
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    try {
      const response = await fetch(ORIGIN, { method: "HEAD" })
      if (response.status < 500) return true
    } catch {}
    // Empaquetada y el servidor ya terminó: no tiene sentido esperar más.
    if (app.isPackaged && !server) return false
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  return false
}

/** Lo que el diagnóstico sabe del servidor que arrancó la app. */
function doctor() {
  return runDoctor({
    origin: ORIGIN,
    port: PORT,
    server: () =>
      app.isPackaged
        ? { running: Boolean(server), exitCode: serverExit }
        : null,
    stt: () => whisper?.status(),
    tts: () => piper?.status()
  })
}

/** La ventana muestra qué falló, con Reintentar y «Copiar diagnóstico». */
async function showBootFailure(reason: string) {
  if (!window) return
  const report = await doctor()
  const html = bootFailurePage(reason, report)
  await window.loadURL(
    `data:text/html;charset=utf-8,${encodeURIComponent(html)}`
  )
  if (!startHidden) window.show()
}

/** Reintentar desde la pantalla de fallo: arranca el servidor otra vez. */
async function retryBoot() {
  if (app.isPackaged && !server) startServer()
  if (await waitForServer()) {
    await window?.loadURL(ORIGIN)
    return
  }
  await showBootFailure("Sigue sin arrancar.")
}

/** La pantalla de fallo (un data: URL en la ventana principal). */
function isBootPage(sender: Electron.WebContents) {
  return (
    sender === window?.webContents &&
    sender.getURL().startsWith("data:text/html")
  )
}

async function createWindow(ready: boolean) {
  const mac = process.platform === "darwin"
  window = new BrowserWindow({
    title: "May-O",
    width: 1280,
    height: 840,
    minWidth: NORMAL_MIN_SIZE.width,
    minHeight: NORMAL_MIN_SIZE.height,
    show: false,
    // Con Mica el fondo es transparente: el material se ve detrás del sidebar.
    backgroundColor: MATERIAL === "mica" ? "#00000000" : "#0b0b0b",
    backgroundMaterial: MATERIAL === "mica" ? "mica" : undefined,
    autoHideMenuBar: true,
    // La barra de May-O es la barra de título; Windows pone sus botones encima
    // (con Snap Layouts) y macOS sus semáforos.
    titleBarStyle: mac ? "hiddenInset" : "hidden",
    titleBarOverlay: mac ? undefined : titleBarOverlay(),
    trafficLightPosition: mac ? { x: 20, y: 20 } : undefined,
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      additionalArguments: [`--mayo-material=${MATERIAL}`]
    }
  })
  window.once("ready-to-show", () => {
    if (!startHidden) window?.show()
  })
  window.on("close", (event) => {
    if (quitting) return
    // Si se eligió, cerrar sale de May-O del todo.
    if (settings && !settings.get().closeToTray) {
      quitting = true
      app.quit()
      return
    }
    // Cerrar la deja en la bandeja (el invocador rápido sigue funcionando).
    event.preventDefault()
    window?.hide()
    announceTrayOnce()
  })
  window.on("closed", () => {
    window = null
  })

  const { webContents } = window
  // Ventanas nuevas (target="_blank"): las páginas, al navegador del sistema;
  // las de la propia app (p. ej. la vista de un artefacto) se abren aquí.
  webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(ORIGIN) || url.startsWith("blob:")) {
      return { action: "allow" }
    }
    if (/^https?:\/\//.test(url)) void shell.openExternal(url)
    return { action: "deny" }
  })
  // Salir de la app (entrar con Google, el inicio de sesión de un conector) va
  // al navegador del sistema: Google no lo deja en una ventana embebida. La
  // vuelta llega por mayo:// (openLink).
  webContents.on("will-navigate", (event, url) => {
    if (url.startsWith(ORIGIN) || !/^https?:\/\//.test(url)) return
    event.preventDefault()
    void shell.openExternal(url)
  })

  // Al iniciar o cerrar sesión, el asistente vuelve a cargar con la cuenta nueva.
  let signedIn: boolean | null = null
  webContents.on("did-navigate", (_event, url) => {
    if (!url.startsWith(ORIGIN)) return
    const route = new URL(url).pathname
    if (route.startsWith("/auth")) return
    const now = !/^\/(signin|signup)/.test(route)
    if (signedIn !== null && now !== signedIn) assistant?.reload()
    signedIn = now
  })

  if (!ready) {
    await showBootFailure(
      app.isPackaged
        ? "El servidor local no respondió en 60 segundos."
        : "No encontré `next dev` en el puerto 47831."
    )
    return
  }
  // Si esta carga se interrumpe (otra navegación, un mayo:// que llega), el
  // resto del arranque (lanzador, asistente, bandeja) sigue igual.
  await window.loadURL(ORIGIN).catch(() => {})
  if (pendingLink) {
    const link = pendingLink
    pendingLink = null
    openLink(link)
  }
}

/** Lo que la página le pide a la ventana (ver preload.ts). */
function listenToPage() {
  // El tema de Windows: se lee mientras themeSource sigue en "system".
  let systemDark: boolean | undefined
  ipcMain.on("theme", (_event, theme: unknown) => {
    if (theme !== "light" && theme !== "dark" && theme !== "system") return
    systemDark ??= nativeTheme.shouldUseDarkColors
    // Los botones de la ventana y los menús del sistema siguen el tema.
    nativeTheme.themeSource = theme
    applyMaterial(systemDark)
  })
  ipcMain.on("material:get", (event) => {
    event.returnValue =
      event.sender === window?.webContents ? appliedMaterial : MATERIAL
  })
  nativeTheme.on("updated", () => {
    if (nativeTheme.themeSource === "system")
      systemDark = nativeTheme.shouldUseDarkColors
    if (process.platform !== "darwin")
      window?.setTitleBarOverlay(titleBarOverlay())
  })
  ipcMain.on("compact:toggle", () => setCompact(!normalBounds))
  ipcMain.on("compact:sync", (event) => {
    event.sender.send("compact", Boolean(normalBounds))
  })
  ipcMain.on("quick:close", () => quick?.hide())
  ipcMain.on("quick:ask", (_event, text: unknown) => {
    if (typeof text !== "string" || !text.trim()) return
    quick?.hide()
    focus()
    window?.webContents.send("ask", text.trim().slice(0, 8000))
  })

  ipcMain.handle(
    "stt:transcribe",
    (
      event,
      wav: unknown,
      language: unknown,
      prompt: unknown,
      purpose: unknown
    ) => {
      if (!isAppPage(event.senderFrame?.url)) throw new Error("No permitido")
      if (!(wav instanceof ArrayBuffer) && !ArrayBuffer.isView(wav)) {
        throw new Error("Audio no válido")
      }
      const buffer = ArrayBuffer.isView(wav)
        ? (wav.buffer.slice(
            wav.byteOffset,
            wav.byteOffset + wav.byteLength
          ) as ArrayBuffer)
        : wav
      // «Mayo» con el modelo rápido; si el elegido ya es ese, uno solo.
      const engine =
        purpose === "wake" && settings?.get().whisperModel !== SPOTTER_MODEL
          ? spotter
          : whisper
      return engine?.transcribe(
        buffer,
        typeof language === "string" ? language.slice(0, 8) : "auto",
        typeof prompt === "string" ? prompt.slice(0, 800) : undefined
      )
    }
  )
  ipcMain.handle("stt:status", () => whisper?.status())
  ipcMain.handle("stt:warm", () => whisper?.warm())
  ipcMain.handle("tts:speak", async (event, text: unknown, voice: unknown) => {
    if (!isAppPage(event.senderFrame?.url)) throw new Error("No permitido")
    if (typeof text !== "string" || typeof voice !== "string") {
      throw new Error("Pedido no válido")
    }
    const wav = await piper?.synthesize(text, voice)
    if (!wav) throw new Error("La voz local no está lista.")
    return new Uint8Array(wav.buffer, wav.byteOffset, wav.byteLength)
  })
  ipcMain.handle("tts:status", () => piper?.status())
  ipcMain.handle("settings:get", () => settings?.get())
  ipcMain.on("assistant:state", (event, state: unknown) => {
    if (!isAssistantHost(event.sender)) return
    if (state && typeof state === "object") {
      assistant?.report(state as Parameters<Assistant["report"]>[0])
    }
  })
  ipcMain.on("assistant:levels", (event, levels: unknown) => {
    if (!isAssistantHost(event.sender) || !levels || typeof levels !== "object")
      return
    const { ai, user } = levels as { ai?: unknown; user?: unknown }
    if (typeof ai !== "number" || typeof user !== "number") return
    assistant?.levels({ ai, user })
  })
  ipcMain.on("assistant:wake", (event) => {
    if (!isAppPage(event.senderFrame?.url)) return
    quick?.hide()
    assistant?.command({ type: "wake", source: "launcher" })
  })
  ipcMain.on("assistant:sleep", (event) => {
    if (!isAppPage(event.senderFrame?.url)) return
    assistant?.command({ type: "sleep" })
  })
  ipcMain.on("assistant:reset", (event) => {
    if (!isAppPage(event.senderFrame?.url)) return
    assistant?.command({ type: "reset" })
  })
  ipcMain.handle("apps:names", (event) => {
    if (!isAppPage(event.senderFrame?.url)) return []
    return actions?.appNames() ?? []
  })
  ipcMain.on("hud:interactive", (_event, interactive: unknown) =>
    assistant?.setHudInteractive(interactive === true)
  )
  ipcMain.on("main:open", (event, route: unknown) => {
    if (!isAppPage(event.senderFrame?.url)) return
    if (typeof route !== "string" || !/^\/[\w\-/?=&%.]*$/.test(route)) return
    focus()
    void window?.loadURL(`${ORIGIN}${route}`)
  })
  // Solo el asistente (y lo que el modelo le pide) toca el computador.
  ipcMain.handle("action:run", (event, name: unknown, input: unknown) => {
    // El asistente y la ventana principal (modo Work); nunca el HUD ni el invocador.
    const allowed =
      isAssistantHost(event.sender) ||
      (event.sender === window?.webContents && isAppPage(event.sender.getURL()))
    if (!allowed) return { ok: false, error: "No permitido" }
    return actions?.run(name, input) ?? { ok: false, error: "No disponible" }
  })
  // Configuración → «Abrir el navegador de Mayo»: la persona inicia sesión a mano.
  ipcMain.handle("browser:open", (event, url: unknown) => {
    if (
      event.sender !== window?.webContents ||
      !isAppPage(event.sender.getURL())
    )
      return { ok: false, error: "No permitido" }
    return actions?.openBrowser(url) ?? { ok: false, error: "No disponible" }
  })
  ipcMain.handle("dialog:pickFolder", async (event, start: unknown) => {
    if (!isAppPage(event.senderFrame?.url)) return null
    const owner = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions = {
      title: "Carpeta de trabajo",
      buttonLabel: "Elegir carpeta",
      properties: ["openDirectory", "createDirectory"],
      defaultPath:
        typeof start === "string" && start ? start : app.getPath("documents")
    }
    const result = owner
      ? await dialog.showOpenDialog(owner, options)
      : await dialog.showOpenDialog(options)
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })
  ipcMain.handle("openin:list", (event) => {
    if (!isAppPage(event.senderFrame?.url)) return []
    return openIn.list()
  })
  ipcMain.handle("openin:open", (event, appId: unknown, folder: unknown) => {
    if (!isAppPage(event.senderFrame?.url)) {
      return { ok: false, error: "No permitido" }
    }
    return openIn.open(appId, folder)
  })
  ipcMain.handle("hotkey:set", (event, name: unknown, accelerator: unknown) => {
    if (!isAppPage(event.senderFrame?.url)) throw new Error("No permitido")
    const key = typeof accelerator === "string" ? accelerator : ""
    const hotkey =
      name === "quick"
        ? quick?.hotkey
        : name === "assistant"
          ? assistant?.hotkey
          : undefined
    if (!hotkey || (key && !ACCELERATOR.test(key))) {
      return { ok: false, accelerator: hotkey?.current() ?? "" }
    }
    const ok = hotkey.set(key)
    if (ok) {
      settings?.set(
        name === "quick" ? { quickHotkey: key } : { assistantHotkey: key }
      )
    }
    tray?.refresh()
    return { ok, accelerator: hotkey.current() }
  })
  ipcMain.handle("app:info", async (event) => {
    if (!isAppPage(event.senderFrame?.url)) throw new Error("No permitido")
    const data = app.getPath("userData")
    const [models, work, screens] = await Promise.all(
      ["models", "work", "screens"].map((dir) =>
        folderSize(path.join(data, dir))
      )
    )
    return {
      version: app.getVersion(),
      dataDir: data,
      sizes: { models, work, screens },
      hotkeys: {
        quick: quick?.hotkey.current() ?? "",
        assistant: assistant?.hotkey.current() ?? ""
      },
      nvidia: await nvidiaGpu()
    }
  })
  ipcMain.on("app:open-folder", (event, which: unknown) => {
    if (!isAppPage(event.senderFrame?.url)) return
    const data = app.getPath("userData")
    const folder =
      which === "models"
        ? path.join(data, "models")
        : which === "logs"
          ? app.getPath("logs")
          : data
    mkdirSync(folder, { recursive: true })
    void shell.openPath(folder)
  })
  ipcMain.handle("app:check-updates", async (event) => {
    if (!isAppPage(event.senderFrame?.url)) throw new Error("No permitido")
    if (!app.isPackaged)
      return "Las actualizaciones se buscan en la app instalada."
    try {
      if (process.platform === "darwin") {
        autoUpdater.autoDownload = false
        const next = (await autoUpdater.checkForUpdates())?.updateInfo.version
        if (!next || next === app.getVersion())
          return "Tienes la última versión."
        void shell.openExternal(RELEASES_URL)
        return `Hay una versión nueva (${next}): bájala de la página que se abrió.`
      }
      const result = await autoUpdater.checkForUpdatesAndNotify()
      const next = result?.updateInfo.version
      return next && next !== app.getVersion()
        ? `Descargando la versión ${next}: se instala al cerrar May-O.`
        : "Tienes la última versión."
    } catch {
      return "No se pudo buscar actualizaciones. Revisa tu conexión."
    }
  })
  // Una sola vez tras actualizar: de qué versión venía (para «Novedades»).
  ipcMain.handle("app:whats-new", (event) => {
    if (event.sender !== window?.webContents || !settings) return null
    const seen = settings.get().lastSeenVersion
    const version = app.getVersion()
    if (seen === version || !app.isPackaged) return null
    settings.set({ lastSeenVersion: version })
    // Recién instalada: nada que contar.
    return seen ? { from: seen, to: version } : null
  })
  // Solo la ventana principal (Configuración) maneja las claves; nunca las lee.
  const isMainPage = (
    event: Electron.IpcMainInvokeEvent | Electron.IpcMainEvent
  ) => event.sender === window?.webContents && isAppPage(event.sender.getURL())
  // La terminal de Work: solo la ventana principal (ni el HUD ni el navegador).
  ipcMain.handle("terminal:create", (event, input: unknown) =>
    isMainPage(event) ? terminals.create(input) : { error: "No permitido" }
  )
  ipcMain.on("terminal:write", (event, id: unknown, data: unknown) => {
    if (isMainPage(event)) terminals.write(id, data)
  })
  ipcMain.on(
    "terminal:resize",
    (event, id: unknown, cols: unknown, rows: unknown) => {
      if (isMainPage(event)) terminals.resize(id, cols, rows)
    }
  )
  ipcMain.handle("terminal:kill", (event, id: unknown) => {
    if (isMainPage(event)) terminals.kill(id)
  })
  ipcMain.handle("terminal:list", (event, cwd: unknown) =>
    isMainPage(event) ? terminals.list(cwd) : []
  )
  ipcMain.handle("terminal:output", (event, id: unknown) =>
    isMainPage(event) ? terminals.output(id) : ""
  )
  ipcMain.handle("localkeys:list", (event) =>
    isMainPage(event) ? (localKeys?.list() ?? []) : []
  )
  ipcMain.handle("localkeys:save", (event, input: unknown) =>
    isMainPage(event)
      ? (localKeys?.save(input) ?? { ok: false, error: "No disponible" })
      : { ok: false, error: "No permitido" }
  )
  ipcMain.handle("localkeys:remove", (event, provider: unknown) => {
    if (isMainPage(event)) localKeys?.remove(provider)
  })
  // La instancia remota, igual: la página la guarda o la quita, nunca lee el token.
  ipcMain.handle("remote:get", (event) =>
    isMainPage(event) ? (remote?.summary() ?? null) : null
  )
  ipcMain.handle("remote:save", (event, input: unknown) =>
    isMainPage(event)
      ? (remote?.save(input) ?? { ok: false, error: "No disponible" })
      : { ok: false, error: "No permitido" }
  )
  ipcMain.handle("remote:remove", (event) => {
    if (isMainPage(event)) remote?.remove()
  })
  ipcMain.handle("app:doctor", (event) => {
    if (!isAppPage(event.senderFrame?.url)) throw new Error("No permitido")
    return doctor()
  })
  ipcMain.handle("app:copy-doctor", async (event) => {
    if (!isAppPage(event.senderFrame?.url) && !isBootPage(event.sender)) {
      throw new Error("No permitido")
    }
    const text = formatDoctorReport(await doctor())
    clipboard.writeText(text)
    return text
  })
  ipcMain.on("boot:action", (event, action: unknown) => {
    if (!isBootPage(event.sender)) return
    if (action === "retry") void retryBoot()
    else if (action === "logs") void shell.openPath(app.getPath("userData"))
    else if (action === "quit") app.quit()
  })
  ipcMain.handle("settings:set", (event, patch: unknown) => {
    if (!isAppPage(event.senderFrame?.url)) throw new Error("No permitido")
    return settings?.setFromPage(patch)
  })
}

const RELEASES_URL =
  "https://github.com/iangelmanuel/may-o-desktop-releases/releases/latest"

// "Ctrl+Alt+K", "Alt+Space", "F9"…: lo que entiende globalShortcut.
const ACCELERATOR =
  /^(?:(?:CommandOrControl|Control|Alt|Shift|Super)\+){0,3}(?:[A-Z0-9]|F(?:[1-9]|1[0-9]|2[0-4])|Space|Up|Down|Left|Right|Home|End|PageUp|PageDown|Insert|Delete)$/

/** Cuánto ocupa una carpeta (0 si no existe). */
async function folderSize(dir: string): Promise<number> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
  let total = 0
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    total += entry.isDirectory()
      ? await folderSize(full)
      : await stat(full)
          .then((info) => info.size)
          .catch(() => 0)
  }
  return total
}

/** La ventana escondida del asistente (la única que ejecuta acciones). */
function isAssistantHost(sender: Electron.WebContents) {
  return Boolean(
    assistant?.windows()[0]?.webContents === sender &&
    isAppPage(sender.getURL())
  )
}

/** Arrancar con la sesión de Windows (escondida en la bandeja, si se eligió). */
function applyLoginItem(openAtLogin: boolean, hidden: boolean) {
  if (!app.isPackaged) return
  app.setLoginItemSettings({ openAtLogin, args: hidden ? ["--hidden"] : [] })
}

/** Solo las páginas de May-O (no un artefacto ni una web externa) usan el IPC. */
function isAppPage(url: string | undefined) {
  return Boolean(url && (url === ORIGIN || url.startsWith(`${ORIGIN}/`)))
}

/**
 * Permisos (micrófono, notificaciones, portapapeles…) solo para las páginas de
 * May-O; un artefacto o una web abierta dentro de la app no los recibe.
 */
function limitPermissions() {
  const { defaultSession } = session
  defaultSession.setPermissionRequestHandler(
    (contents, _permission, callback, details) => {
      callback(isAppPage(details.requestingUrl) || isAppPage(contents.getURL()))
    }
  )
  defaultSession.setPermissionCheckHandler((_contents, _permission, origin) =>
    isAppPage(origin)
  )
}

/**
 * Mica toma el tono de Windows, no el de la app (la ventana sin marco no
 * recibe themeSource): con la app clara y Windows oscuro el sidebar quedaba
 * gris. Si los temas no coinciden, la ventana va sin Mica.
 */
function windowMaterial(systemDark: boolean) {
  if (MATERIAL !== "mica") return "none"
  const source = nativeTheme.themeSource
  const matches = source === "system" || (source === "dark") === systemDark
  return matches ? "mica" : "none"
}

/** Pone o quita Mica y avisa a la página (data-material en <html>). */
function applyMaterial(systemDark: boolean) {
  if (!window || MATERIAL !== "mica") return
  const material = windowMaterial(systemDark)
  if (material === appliedMaterial) return
  appliedMaterial = material
  window.setBackgroundMaterial(material)
  window.setBackgroundColor(
    material === "mica"
      ? "#00000000"
      : nativeTheme.shouldUseDarkColors
        ? "#0b0b0b"
        : "#ffffff"
  )
  window.webContents.send("material", material)
}

/** Botones de la ventana transparentes sobre la barra de May-O, con la tinta del tema. */
function titleBarOverlay() {
  return {
    color: "#00000000",
    symbolColor: nativeTheme.shouldUseDarkColors
      ? SYMBOL_COLOR.dark
      : SYMBOL_COLOR.light,
    height: TITLE_BAR_HEIGHT
  }
}

/**
 * Modo compacto: la ventana pequeña, abajo a la derecha y siempre encima, para
 * tener la conversación al lado de otra app. La página se acomoda sola (por
 * debajo de 768px el sidebar se esconde).
 */
function setCompact(on: boolean) {
  if (!window || on === Boolean(normalBounds)) return
  if (on) {
    if (window.isMaximized()) window.unmaximize()
    normalBounds = window.getBounds()
    const { workArea } = screen.getDisplayMatching(normalBounds)
    const height = Math.min(COMPACT.height, workArea.height - 32)
    window.setMinimumSize(COMPACT.minWidth, COMPACT.minHeight)
    window.setBounds(
      {
        x: workArea.x + workArea.width - COMPACT.width - 16,
        y: workArea.y + workArea.height - height - 16,
        width: COMPACT.width,
        height
      },
      true
    )
    window.setAlwaysOnTop(settings?.get().compactOnTop ?? true, "floating")
  } else {
    const bounds = normalBounds
    normalBounds = null
    window.setAlwaysOnTop(false)
    window.setMinimumSize(NORMAL_MIN_SIZE.width, NORMAL_MIN_SIZE.height)
    if (bounds) window.setBounds(bounds, true)
  }
  window.webContents.send("compact", on)
  tray?.refresh()
}

/** La primera vez que se cierra, avisa que May-O sigue en la bandeja. */
function announceTrayOnce() {
  if (!settings || settings.get().trayHint) return
  settings.set({ trayHint: true })
  tray?.notify(
    "May-O sigue aquí",
    quick?.hotkey.current()
      ? `Pregúntale con ${quick.hotkey.current().replace("Space", "Espacio")} desde cualquier app, o ábrela desde la bandeja.`
      : "Ábrela desde la bandeja o sal desde su menú."
  )
}

/**
 * mayo://auth/callback#access_token=… → <servidor>/auth/callback#access_token=…
 * y mayo://mcp-oauth?code=…&state=… → <servidor>/api/mcp/oauth/callback?code=…
 */
function openLink(link: string) {
  if (!window) {
    pendingLink = link
    return
  }
  let url: URL
  try {
    url = new URL(link)
  } catch {
    return
  }
  const target = DEEP_LINKS[`${url.host}${url.pathname}`.replace(/\/+$/, "")]
  if (!target) return
  void window.loadURL(`${ORIGIN}${target}${url.search}${url.hash}`)
  focus()
}

function focus() {
  if (!window) return
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
}

/** El nombre de la tarjeta NVIDIA (vendor 0x10de), o `null`. */
async function nvidiaGpu(): Promise<string | null> {
  // La versión de whisper con CUDA solo existe para Windows.
  if (process.platform !== "win32") return null
  try {
    const info = (await app.getGPUInfo("basic")) as {
      gpuDevice?: { vendorId: number; deviceString?: string }[]
    }
    const device = info.gpuDevice?.find((item) => item.vendorId === 0x10de)
    return device ? (device.deviceString ?? "NVIDIA") : null
  } catch {
    return null
  }
}
