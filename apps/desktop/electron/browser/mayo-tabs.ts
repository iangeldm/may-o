import { BrowserWindow, app } from "electron"
import path from "node:path"
import {
  PageWatch,
  browserUserAgent,
  isWebUrl
} from "../../src/features/desktop/libs/browser-page"
import {
  type CdpSession,
  cdpClick,
  cdpEnter,
  electronSession,
  watchPage,
  withTimeout
} from "./cdp"
import {
  LOAD_TIMEOUT_MS,
  SCRIPT_TIMEOUT_MS,
  type Tab,
  dialogBlocks
} from "./tab"

/*
 * El navegador de Mayo: ventanas propias (una por pestaña). Perfil aparte y
 * persistente (`persist:mayo-browser`): las sesiones que inicies ahí se
 * quedan. Sin Node ni preload: la página no ve nada de May-O. Lo que el
 * asistente lee corre en un mundo aislado. La consola y los diálogos llegan
 * por CDP (`webContents.debugger`).
 */

const PARTITION = "persist:mayo-browser"
const WORLD = 1999

export interface MayoTabs {
  list: () => Tab[]
  /** Una ventana nueva (vacía) que queda como la actual. */
  open: () => Tab
  current: () => Tab | null
  select: (tab: Tab) => void
  /** La ventana de una pestaña, para traerla al frente con el foco. */
  window: (tab: Tab) => BrowserWindow | undefined
}

export function createMayoTabs(): MayoTabs {
  const tabs: { tab: Tab; window: BrowserWindow }[] = []
  let current: Tab | null = null

  function open(): Tab {
    const window = new BrowserWindow({
      width: 1200,
      height: 820,
      title: "Navegador de Mayo",
      autoHideMenuBar: true,
      webPreferences: {
        partition: PARTITION,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        // Mayo lee la página aunque esté de fondo.
        backgroundThrottling: false
      }
    })
    const contents = window.webContents
    // Como un Chrome normal: con "Electron/…" muchas páginas piden captcha.
    contents.setUserAgent(browserUserAgent(contents.getUserAgent()))
    // Las ventanas nuevas que abra la página quedan como pestañas de Mayo.
    contents.setWindowOpenHandler(({ url }) => {
      if (isWebUrl(url)) void open().load(url)
      return { action: "deny" }
    })
    // Nada de file://, chrome:// ni protocolos raros desde la página.
    contents.on("will-navigate", (event, url) => {
      if (!isWebUrl(url)) event.preventDefault()
    })
    // Atajos básicos: atrás, adelante, recargar.
    contents.on("before-input-event", (_event, input) => {
      if (input.type !== "keyDown") return
      if (input.alt && input.key === "ArrowLeft")
        contents.navigationHistory.goBack()
      if (input.alt && input.key === "ArrowRight")
        contents.navigationHistory.goForward()
      if (input.key === "F5") contents.reload()
    })
    contents.session.setPermissionRequestHandler((_wc, permission, done) =>
      // Ni cámara, ni micrófono, ni ubicación, ni notificaciones.
      done(
        permission === "clipboard-sanitized-write" ||
          permission === "fullscreen"
      )
    )
    contents.session.on("will-download", (_event, item) => {
      item.setSavePath(path.join(app.getPath("downloads"), item.getFilename()))
    })

    const tab = mayoTab(window)
    window.on("focus", () => (current = tab))
    window.on("closed", () => {
      const index = tabs.findIndex((item) => item.window === window)
      if (index >= 0) tabs.splice(index, 1)
      if (current === tab) current = tabs.at(-1)?.tab ?? null
    })
    tabs.push({ tab, window })
    current = tab
    return tab
  }

  return {
    list: () => tabs.map((item) => item.tab),
    open,
    current: () => (current && !current.isClosed() ? current : null),
    select: (tab) => (current = tab),
    window: (tab) => tabs.find((item) => item.tab === tab)?.window
  }
}

function mayoTab(window: BrowserWindow): Tab {
  const contents = window.webContents
  const watch = new PageWatch()
  /*
   * CDP se conecta después de la primera carga: si se engancha a la ventana
   * vacía, el cambio de proceso de esa carga corta los comandos pendientes.
   */
  let cdp: Promise<CdpSession> | null = null
  function session() {
    cdp ??= (async () => {
      const created = electronSession(contents)
      await watchPage(created, watch)
      return created
    })()
    return cdp
  }

  return {
    id: String(contents.id),
    watch,
    owned: true,
    title: async () => contents.getTitle(),
    url: async () => contents.getURL(),
    async load(url) {
      window.showInactive()
      await withTimeout(
        contents.loadURL(url),
        LOAD_TIMEOUT_MS,
        "La página tardó demasiado en cargar."
      ).catch((error: unknown) => {
        // Una redirección o un recurso que falla no es que la página no cargó.
        if (contents.getURL() === "about:blank" || !contents.getURL())
          throw error
      })
      await session()
    },
    async settle() {
      if (!contents.isLoading()) return
      await withTimeout(
        new Promise<void>((resolve) =>
          contents.once("did-stop-loading", () => resolve())
        ),
        LOAD_TIMEOUT_MS,
        ""
      ).catch(() => {})
    },
    async evaluate<T>(code: string) {
      dialogBlocks(watch)
      return (await withTimeout(
        contents.executeJavaScriptInIsolatedWorld(WORLD, [{ code }]),
        SCRIPT_TIMEOUT_MS,
        "La página no respondió."
      )) as T
    },
    // Por CDP: con `sendInputEvent` el primer clic en una ventana recién mostrada se perdía.
    click: async (x, y) => cdpClick(await session(), x, y),
    insertText: (text) => contents.insertText(text),
    pressEnter: async () => cdpEnter(await session()),
    async back() {
      const history = contents.navigationHistory
      if (!history.canGoBack()) return false
      history.goBack()
      return true
    },
    capture: () => contents.capturePage(),
    async show() {
      window.showInactive()
    },
    async close() {
      window.destroy()
    },
    async answerDialog(accept, text) {
      const cdpSession = await session()
      await cdpSession.send("Page.handleJavaScriptDialog", {
        accept,
        ...(text !== undefined && { promptText: text })
      })
      watch.dialog = null
    },
    isClosed: () => window.isDestroyed()
  }
}
