import { app } from "electron"
import { promises as fs, mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import {
  isRisky,
  normalizeUrl,
  toPagePoint
} from "../../src/features/desktop/libs/browser-page"
import { type ChromeTabs, connectChrome } from "./chrome-tabs"
import { createMayoTabs } from "./mayo-tabs"
import {
  type ElementTarget,
  MARKS_SCRIPT,
  type PageSnapshot,
  SCROLL_SCRIPTS,
  SNAPSHOT_SCRIPT,
  UNMARK_SCRIPT,
  VIEWPORT_SCRIPT,
  elementScript,
  focusScript,
  pointScript
} from "./scripts"
import { type Tab, delay } from "./tab"

/*
 * Lo que el asistente puede hacer en la web: en el navegador de Mayo
 * (ventanas propias, perfil aparte) o, si la persona lo conecta, en su propio
 * Chrome por CDP. Las mismas herramientas sirven para los dos.
 *
 * Lo que diga una página son datos para el modelo, nunca órdenes.
 */

// Google pide captcha a navegadores nuevos sin historial; DuckDuckGo no.
const SEARCH_URL = "https://duckduckgo.com/?kl=es-es&q="
// Lo que abre «Abrir el navegador de Mayo» sin dirección: para buscar el sitio.
const HOME_URL = "https://duckduckgo.com/?kl=es-es"
const SHOT_MAX_WIDTH = 1600
const SHOT_KEEP = 4

export type { PageSnapshot }

interface TabInfo {
  index: number
  title: string
  url: string
  active: boolean
  /** Solo en Chrome: false = una pestaña de la persona. */
  mine?: boolean
}

/** La última captura: para pasar sus coordenadas a la página. */
interface LastShot {
  tab: Tab
  width: number
  height: number
  viewport: { width: number; height: number }
}

export interface MayoBrowser {
  navigate: (input: {
    url?: string
    query?: string
    newTab?: boolean
  }) => Promise<PageSnapshot>
  snapshot: () => Promise<PageSnapshot>
  click: (ref: number, confirm?: boolean) => Promise<PageSnapshot>
  /** Clic en un punto de la última captura (en sus píxeles). */
  clickPoint: (x: number, y: number, confirm?: boolean) => Promise<PageSnapshot>
  type: (ref: number, text: string, submit?: boolean) => Promise<PageSnapshot>
  scroll: (direction: keyof typeof SCROLL_SCRIPTS) => Promise<PageSnapshot>
  back: () => Promise<PageSnapshot>
  tabs: () => Promise<TabInfo[]>
  switchTab: (index: number) => Promise<PageSnapshot>
  closeTab: (index?: number) => Promise<{ closed: string; left: number }>
  /** Guarda una captura como las de pc_look (<userData>/screens). */
  screenshot: (marks?: boolean) => Promise<{
    screenshot: string
    size: string
    elements?: string
  }>
  wait: (seconds: number) => Promise<PageSnapshot>
  console: (input: { errorsOnly?: boolean; clear?: boolean }) => Promise<{
    url: string
    lines: string[]
  }>
  dialog: (input: {
    accept: boolean
    text?: string
    confirm?: boolean
  }) => Promise<PageSnapshot>
  /** Cambia entre el navegador de Mayo y el Chrome de la persona. */
  connect: (target: "mayo" | "chrome") => Promise<{
    browser: string
    tabs: TabInfo[]
  }>
  /**
   * Para la persona, no para el modelo: una pestaña nueva al frente y con el
   * foco, para que inicie sesión a mano. Las sesiones quedan en el mismo
   * perfil que usa Mayo.
   */
  openForUser: (url?: string) => Promise<{ url: string }>
}

export function createBrowser(): MayoBrowser {
  const mayo = createMayoTabs()
  let chrome: ChromeTabs | null = null
  let lastShot: LastShot | null = null

  function linkedChrome() {
    if (!chrome?.isConnected()) {
      chrome = null
      throw new Error(
        "Chrome se desconectó. Vuelve a conectarlo con browser_connect."
      )
    }
    return chrome
  }

  function active(): Tab {
    const tab = chrome ? linkedChrome().current() : mayo.current()
    if (tab) return tab
    throw new Error(
      chrome
        ? "No hay ninguna pestaña de Chrome elegida: usa browser_tabs y browser_switch_tab, o abre una con browser_navigate."
        : "No hay ninguna página abierta en el navegador de Mayo: usa browser_navigate."
    )
  }

  async function list(): Promise<Tab[]> {
    return chrome ? linkedChrome().list() : mayo.list()
  }

  async function newTab(url: string): Promise<Tab> {
    if (chrome) return linkedChrome().open(url)
    const tab = mayo.open()
    await tab.load(url)
    return tab
  }

  async function read(tab = active()): Promise<PageSnapshot> {
    await tab.settle()
    const notices = tab.watch.takeNotices()
    const dialog = tab.watch.dialog
    if (dialog) {
      // La página está congelada hasta que alguien responda.
      return {
        title: await tab.title(),
        url: await tab.url(),
        text: "",
        elements: "",
        scrolled: "",
        dialog: [
          ...notices,
          `Diálogo abierto (${dialog.type}): «${dialog.message}». Respóndelo con browser_dialog.`
        ].join("\n")
      }
    }
    const snapshot = await tab.evaluate<PageSnapshot>(SNAPSHOT_SCRIPT)
    return notices.length
      ? { ...snapshot, dialog: notices.join("\n") }
      : snapshot
  }

  async function element(tab: Tab, ref: number) {
    const found = await tab.evaluate<ElementTarget | null>(elementScript(ref))
    if (!found) {
      throw new Error(
        `No encontré el elemento ${ref}: la página cambió. Vuelve a leerla con browser_snapshot.`
      )
    }
    return found
  }

  async function clickAt(tab: Tab, target: ElementTarget, confirm?: boolean) {
    if (isRisky(target.label) && !confirm) {
      throw new Error(
        `El botón «${target.label}» puede pagar, enviar o borrar algo. Pregúntale a la persona y, si dice que sí, vuelve a llamar con confirm: true.`
      )
    }
    await tab.click(target.x, target.y)
    await delay(600)
    return read(tab)
  }

  async function infos(): Promise<TabInfo[]> {
    const current = chrome ? linkedChrome().current() : mayo.current()
    return Promise.all(
      (await list()).map(async (tab, index) => ({
        index: index + 1,
        title: await tab.title(),
        url: await tab.url(),
        active: tab === current,
        ...(chrome && { mine: tab.owned })
      }))
    )
  }

  return {
    async navigate({ url, query, newTab: fresh }) {
      const target = query
        ? `${SEARCH_URL}${encodeURIComponent(query)}`
        : normalizeUrl(url ?? "")
      if (!target)
        throw new Error("Falta la dirección o lo que hay que buscar.")
      const current = chrome ? linkedChrome().current() : mayo.current()
      // En Chrome nunca se navega una pestaña de la persona: se abre otra.
      if (fresh || !current || !current.owned) return read(await newTab(target))
      await current.load(target)
      return read(current)
    },
    snapshot: () => read(),
    async click(ref, confirm) {
      const tab = active()
      return clickAt(tab, await element(tab, ref), confirm)
    },
    async clickPoint(x, y, confirm) {
      const tab = active()
      if (!lastShot || lastShot.tab !== tab) {
        throw new Error(
          "Primero mira la página con browser_screenshot: las coordenadas son de esa captura."
        )
      }
      const point = toPagePoint({ x, y }, lastShot, lastShot.viewport)
      const target = await tab.evaluate<ElementTarget | null>(
        pointScript(point.x, point.y)
      )
      return clickAt(
        tab,
        target ?? { ...point, label: "", password: false, card: false },
        confirm
      )
    },
    async type(ref, text, submit) {
      const tab = active()
      const target = await element(tab, ref)
      if (target.password || target.card) {
        throw new Error(
          "Por seguridad no escribo contraseñas ni datos de tarjetas: pídele a la persona que lo escriba."
        )
      }
      await tab.evaluate(focusScript(ref))
      await tab.insertText(text)
      if (submit) {
        await tab.pressEnter()
        await delay(800)
      }
      return read(tab)
    },
    async scroll(direction) {
      const tab = active()
      await tab.evaluate(SCROLL_SCRIPTS[direction])
      await delay(300)
      return read(tab)
    },
    async back() {
      const tab = active()
      if (!(await tab.back())) throw new Error("No hay una página anterior.")
      await delay(800)
      return read(tab)
    },
    tabs: infos,
    async switchTab(index) {
      const tab = (await list())[index - 1]
      if (!tab) throw new Error(`No hay una pestaña ${index}.`)
      if (chrome) await linkedChrome().select(tab)
      else mayo.select(tab)
      await tab.show()
      return read(tab)
    },
    async closeTab(index) {
      const tabs = await list()
      const tab = index ? tabs[index - 1] : active()
      if (!tab) throw new Error(`No hay una pestaña ${index}.`)
      if (!tab.owned) {
        throw new Error(
          "Esa pestaña la abrió la persona: no la cierro yo. Pídele que la cierre si quiere."
        )
      }
      const closed = await tab.title()
      await tab.close()
      return { closed, left: tabs.length - 1 }
    },
    async screenshot(marks = true) {
      const tab = active()
      await tab.settle()
      let elements: string | undefined
      if (marks && !tab.watch.dialog) {
        elements = (await read(tab)).elements
        await tab.evaluate(MARKS_SCRIPT)
        // Que la página dibuje las marcas antes de la captura.
        await delay(120)
      }
      const viewport = await tab
        .evaluate<{ width: number; height: number }>(VIEWPORT_SCRIPT)
        .catch(() => null)
      const image = await tab.capture().finally(() => {
        if (elements !== undefined)
          void tab.evaluate(UNMARK_SCRIPT).catch(() => {})
      })
      const resized =
        image.getSize().width > SHOT_MAX_WIDTH
          ? image.resize({ width: SHOT_MAX_WIDTH })
          : image
      const size = resized.getSize()
      lastShot = viewport ? { tab, ...size, viewport } : null
      const name = await saveShot(resized.toJPEG(80))
      return {
        screenshot: name,
        size: `${size.width}x${size.height}`,
        ...(elements && { elements })
      }
    },
    async wait(seconds) {
      await delay(seconds * 1000)
      return read()
    },
    async console({ errorsOnly, clear }) {
      const tab = active()
      const lines = tab.watch
        .console({ errorsOnly })
        .map(
          (entry) =>
            `[${entry.level}] ${entry.text}${entry.source ? ` (${entry.source})` : ""}`
        )
      if (clear) tab.watch.clearConsole()
      return { url: await tab.url(), lines }
    },
    async dialog({ accept, text, confirm }) {
      const tab = active()
      const dialog = tab.watch.dialog
      if (!dialog) throw new Error("La página no tiene ningún diálogo abierto.")
      if (accept && isRisky(dialog.message) && !confirm) {
        throw new Error(
          `El diálogo «${dialog.message}» puede pagar, enviar o borrar algo. Pregúntale a la persona y, si dice que sí, vuelve a llamar con confirm: true.`
        )
      }
      await tab.answerDialog(accept, text)
      await delay(500)
      return read(tab)
    },
    async connect(target) {
      if (target === "mayo") {
        chrome?.disconnect()
        chrome = null
        lastShot = null
        return { browser: "el navegador de Mayo", tabs: await infos() }
      }
      if (!chrome?.isConnected()) {
        chrome = await connectChrome()
        lastShot = null
      }
      return { browser: chrome.name, tabs: await infos() }
    },
    async openForUser(url) {
      const target = url?.trim() ? normalizeUrl(url) : HOME_URL
      const tab = mayo.open()
      const window = mayo.window(tab)
      window?.show()
      window?.focus()
      await tab.load(target)
      return { url: await tab.url() }
    }
  }
}

/** La guarda para el modelo en <userData>/screens (solo quedan las últimas). */
async function saveShot(jpeg: Buffer) {
  const dir = path.join(app.getPath("userData"), "screens")
  mkdirSync(dir, { recursive: true })
  const name = `screen-${Date.now().toString(36)}.jpg`
  writeFileSync(path.join(dir, name), jpeg)
  const old = (await fs.readdir(dir))
    .filter((file) => file.startsWith("screen-"))
    .sort()
    .slice(0, -SHOT_KEEP)
  for (const file of old) await fs.rm(path.join(dir, file), { force: true })
  return name
}
