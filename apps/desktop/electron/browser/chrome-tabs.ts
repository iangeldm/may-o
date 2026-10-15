import { nativeImage } from "electron"
import { readFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import {
  PageWatch,
  chromiumProfiles,
  devToolsEndpoint
} from "../../src/features/desktop/libs/browser-page"
import {
  CdpConnection,
  type CdpSession,
  cdpClick,
  cdpEnter,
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
 * El Chrome de la persona, con sus sesiones, por CDP. Chrome solo lo permite
 * si la persona activó la depuración remota: chrome://inspect/#remote-debugging
 * (Chrome 144+, pregunta antes de dejar entrar) o `--remote-debugging-port`.
 * Las pestañas de la persona se leen y se manejan, pero Mayo navega y cierra
 * solo las que abrió ella (cada una en su propia ventana, de fondo).
 */

// Chrome le pregunta a la persona si deja conectar: hay que darle tiempo.
const CONNECT_TIMEOUT_MS = 60_000
const LEGACY_PORT = 9222
export const CHROME_HELP =
  "Para usar tu Chrome, ábrelo, entra a chrome://inspect/#remote-debugging y activa la depuración remota; luego vuelve a intentarlo y acepta el aviso que muestra Chrome."

export interface ChromeTabs {
  /** Chrome, Edge o Brave: el que se conectó. */
  name: string
  list: () => Promise<Tab[]>
  /** Una pestaña nueva de Mayo (ventana aparte, de fondo) con esa dirección. */
  open: (url: string) => Promise<Tab>
  current: () => Tab | null
  select: (tab: Tab) => Promise<void>
  disconnect: () => void
  isConnected: () => boolean
}

interface TargetInfo {
  targetId: string
  type: string
  title: string
  url: string
}

export async function connectChrome(): Promise<ChromeTabs> {
  const { connection, name } = await reach()
  const tabs = new Map<string, Tab>()
  const owned = new Set<string>()
  const infos = new Map<string, TargetInfo>()
  let current: Tab | null = null

  connection.onEvent((method, params) => {
    const data = params as { targetInfo?: TargetInfo; targetId?: string }
    if (
      method === "Target.targetCreated" ||
      method === "Target.targetInfoChanged"
    ) {
      if (data.targetInfo) infos.set(data.targetInfo.targetId, data.targetInfo)
    }
    if (method === "Target.targetDestroyed" && data.targetId) {
      infos.delete(data.targetId)
      tabs.delete(data.targetId)
      if (current?.id === data.targetId) current = null
    }
  })
  await connection.send("Target.setDiscoverTargets", { discover: true })

  function tabFor(info: TargetInfo): Tab {
    let tab = tabs.get(info.targetId)
    if (!tab) {
      tab = chromeTab(connection, info.targetId, owned.has(info.targetId), () =>
        infos.get(info.targetId)
      )
      tabs.set(info.targetId, tab)
    }
    return tab
  }

  return {
    name,
    async list() {
      const { targetInfos } = await connection.send<{
        targetInfos: TargetInfo[]
      }>("Target.getTargets")
      for (const info of targetInfos) infos.set(info.targetId, info)
      return targetInfos
        .filter((info) => info.type === "page" && !isInternal(info.url))
        .map(tabFor)
    },
    async open(url) {
      const { targetId } = await connection.send<{ targetId: string }>(
        "Target.createTarget",
        { url: "about:blank", newWindow: true, background: true }
      )
      owned.add(targetId)
      const info = { targetId, type: "page", title: "", url }
      if (!infos.has(targetId)) infos.set(targetId, info)
      const tab = tabFor(info)
      current = tab
      await tab.load(url)
      return tab
    },
    current: () => (current && !current.isClosed() ? current : null),
    async select(tab) {
      current = tab
      await connection
        .send("Target.activateTarget", { targetId: tab.id })
        .catch(() => {})
    },
    disconnect: () => connection.close(),
    isConnected: () => !connection.closed
  }
}

/** Busca un Chrome con la depuración remota activa y se conecta. */
async function reach(): Promise<{ connection: CdpConnection; name: string }> {
  const candidates: { name: string; url: string }[] = []
  for (const profile of chromiumProfiles(
    process.platform,
    process.env,
    os.homedir()
  )) {
    const text = await readFile(
      path.join(profile.dir, "DevToolsActivePort"),
      "utf8"
    ).catch(() => "")
    const url = devToolsEndpoint(text)
    if (url) candidates.push({ name: profile.name, url })
  }
  // Un Chrome abierto a mano con --remote-debugging-port=9222.
  const legacy = await fetch(`http://127.0.0.1:${LEGACY_PORT}/json/version`, {
    signal: AbortSignal.timeout(1500)
  })
    .then((response) => response.json() as Promise<Record<string, string>>)
    .catch(() => null)
  if (legacy?.webSocketDebuggerUrl) {
    candidates.push({
      name: legacy.Browser?.split("/")[0] ?? "Chrome",
      url: legacy.webSocketDebuggerUrl
    })
  }
  // DevToolsActivePort queda escrito aunque Chrome ya esté cerrado.
  for (const candidate of candidates) {
    const connection = await CdpConnection.open(
      candidate.url,
      CONNECT_TIMEOUT_MS
    ).catch(() => null)
    if (connection) return { connection, name: candidate.name }
  }
  throw new Error(CHROME_HELP)
}

function isInternal(url: string) {
  return /^(chrome|edge|brave|devtools|chrome-extension|chrome-untrusted):/i.test(
    url
  )
}

function chromeTab(
  connection: CdpConnection,
  targetId: string,
  owned: boolean,
  info: () => TargetInfo | undefined
): Tab {
  const watch = new PageWatch()
  let attached: Promise<{ session: CdpSession; frameId: () => string }> | null =
    null
  let loading = false
  const stopped = new Set<() => void>()

  function attach() {
    attached ??= (async () => {
      const { sessionId } = await connection.send<{ sessionId: string }>(
        "Target.attachToTarget",
        { targetId, flatten: true }
      )
      const session = connection.session(sessionId)
      /*
       * Una pestaña de fondo está "oculta": Chrome no la dibuja y descarta
       * los clics. Así se comporta como si estuviera al frente, sin robarle
       * el foco a la persona.
       */
      await session
        .send("Emulation.setFocusEmulationEnabled", { enabled: true })
        .catch(() => {})
      const { frameTree } = await session.send<{
        frameTree: { frame: { id: string } }
      }>("Page.getFrameTree")
      let mainFrame = frameTree.frame.id
      session.on((method, params) => {
        const data = params as {
          frameId?: string
          frame?: { id: string; parentId?: string }
        }
        if (
          method === "Page.frameNavigated" &&
          data.frame &&
          !data.frame.parentId
        )
          mainFrame = data.frame.id
        if (method === "Page.frameStartedLoading" && data.frameId === mainFrame)
          loading = true
        if (
          method === "Page.frameStoppedLoading" &&
          data.frameId === mainFrame
        ) {
          loading = false
          for (const done of stopped) done()
          stopped.clear()
        }
      })
      await watchPage(session, watch)
      return { session, frameId: () => mainFrame }
    })()
    attached.catch(() => (attached = null))
    return attached
  }

  function stopLoading() {
    return withTimeout(
      new Promise<void>((resolve) => stopped.add(resolve)),
      LOAD_TIMEOUT_MS,
      ""
    ).catch(() => {})
  }

  return {
    id: targetId,
    watch,
    owned,
    title: async () => info()?.title ?? "",
    url: async () => info()?.url ?? "",
    async load(url) {
      const { session } = await attach()
      const done = stopLoading()
      const result = await session.send<{
        errorText?: string
        loaderId?: string
      }>("Page.navigate", { url })
      if (result.errorText)
        throw new Error(`No pude abrir la página (${result.errorText}).`)
      // Sin `loaderId` fue un cambio dentro de la misma página: no carga nada.
      if (result.loaderId) await done
    },
    async settle() {
      await attach()
      if (loading) await stopLoading()
    },
    async evaluate<T>(code: string) {
      dialogBlocks(watch)
      const { session, frameId } = await attach()
      // Un mundo aislado por llamada: el de antes muere al navegar.
      const { executionContextId } = await session.send<{
        executionContextId: number
      }>("Page.createIsolatedWorld", {
        frameId: frameId(),
        worldName: "mayo"
      })
      const evaluated = await withTimeout(
        session.send<{
          result: { value?: unknown }
          exceptionDetails?: { exception?: { description?: string } }
        }>("Runtime.evaluate", {
          expression: code,
          contextId: executionContextId,
          returnByValue: true,
          awaitPromise: true
        }),
        SCRIPT_TIMEOUT_MS,
        "La página no respondió."
      )
      if (evaluated.exceptionDetails) {
        throw new Error(
          evaluated.exceptionDetails.exception?.description?.split("\n")[0] ??
            "El script falló en la página."
        )
      }
      return evaluated.result.value as T
    },
    click: async (x, y) => cdpClick((await attach()).session, x, y),
    async insertText(text) {
      const { session } = await attach()
      await session.send("Input.insertText", { text })
    },
    pressEnter: async () => cdpEnter((await attach()).session),
    async back() {
      const { session } = await attach()
      const history = await session.send<{
        currentIndex: number
        entries: { id: number }[]
      }>("Page.getNavigationHistory")
      const previous = history.entries[history.currentIndex - 1]
      if (!previous) return false
      await session.send("Page.navigateToHistoryEntry", {
        entryId: previous.id
      })
      return true
    },
    async capture() {
      const { session } = await attach()
      // Una pestaña de fondo no se dibuja y la captura no llega nunca.
      const { data } = await withTimeout(
        session.send<{ data: string }>("Page.captureScreenshot", {
          format: "jpeg",
          quality: 80
        }),
        SCRIPT_TIMEOUT_MS,
        "Chrome no dibuja esa pestaña porque está de fondo: pásate a ella con browser_switch_tab."
      )
      return nativeImage.createFromBuffer(Buffer.from(data, "base64"))
    },
    async show() {
      await attach()
    },
    async close() {
      await connection.send("Target.closeTarget", { targetId })
    },
    async answerDialog(accept, text) {
      const { session } = await attach()
      await session.send("Page.handleJavaScriptDialog", {
        accept,
        ...(text !== undefined && { promptText: text })
      })
      watch.dialog = null
    },
    isClosed: () => connection.closed || !info()
  }
}
