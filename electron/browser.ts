import { BrowserWindow, app } from "electron"
import { promises as fs, mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"

/*
 * El navegador de Mayo: ventanas propias (una por pestaña) que el asistente
 * puede leer y manejar. Perfil aparte y persistente (`persist:mayo-browser`):
 * las sesiones que inicies ahí se quedan. Sin Node ni preload: la página no
 * ve nada de May-O. Lo que el asistente lee corre en un mundo aislado
 * (`executeJavaScriptInIsolatedWorld`), así la página no puede cambiarlo.
 *
 * Lo que diga una página son datos para el modelo, nunca órdenes.
 */

const PARTITION = "persist:mayo-browser"
const WORLD = 1999
const LOAD_TIMEOUT_MS = 15_000
// Google pide captcha a navegadores nuevos sin historial; DuckDuckGo no.
const SEARCH_URL = "https://duckduckgo.com/?kl=es-es&q="
const MAX_TEXT = 5000
const MAX_ELEMENTS = 150
// Botones que pagan, compran, envían o borran: piden confirmación.
const RISKY =
  /\b(pagar|paga|comprar|compra|checkout|pay|buy|order|pedido|confirmar|confirm|enviar|send|submit|publicar|post|eliminar|borrar|delete|remove|transferir|transfer|suscrib|subscribe)/i

interface PageSnapshot {
  title: string
  url: string
  text: string
  elements: string
  scrolled: string
}

interface MayoBrowser {
  navigate: (input: {
    url?: string
    query?: string
    newTab?: boolean
  }) => Promise<PageSnapshot>
  snapshot: () => Promise<PageSnapshot>
  click: (ref: number, confirm?: boolean) => Promise<PageSnapshot>
  type: (ref: number, text: string, submit?: boolean) => Promise<PageSnapshot>
  scroll: (direction: "up" | "down" | "top" | "bottom") => Promise<PageSnapshot>
  back: () => Promise<PageSnapshot>
  tabs: () => { index: number; title: string; url: string; active: boolean }[]
  switchTab: (index: number) => Promise<PageSnapshot>
  closeTab: (index?: number) => { closed: string; left: number }
  /** Guarda una captura como las de pc_look (<userData>/screens). */
  screenshot: () => Promise<{ screenshot: string; size: string }>
  wait: (seconds: number) => Promise<PageSnapshot>
  /**
   * Para la persona, no para el modelo: una pestaña nueva al frente y con el
   * foco, para que inicie sesión a mano. Las sesiones quedan en el mismo
   * perfil que usa Mayo.
   */
  openForUser: (url?: string) => Promise<{ url: string }>
}

// Lo que abre «Abrir el navegador de Mayo» sin dirección: para buscar el sitio.
const HOME_URL = "https://duckduckgo.com/?kl=es-es"

export function createBrowser(): MayoBrowser {
  const windows: BrowserWindow[] = []
  let current: BrowserWindow | null = null

  function open(): BrowserWindow {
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
      if (isWebUrl(url)) void load(open(), url)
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
    window.on("focus", () => (current = window))
    window.on("closed", () => {
      const index = windows.indexOf(window)
      if (index >= 0) windows.splice(index, 1)
      if (current === window) current = windows.at(-1) ?? null
    })
    windows.push(window)
    current = window
    return window
  }

  function active(): BrowserWindow {
    if (current && !current.isDestroyed()) return current
    throw new Error(
      "No hay ninguna página abierta en el navegador de Mayo: usa browser_navigate."
    )
  }

  async function load(window: BrowserWindow, url: string) {
    window.showInactive()
    await withTimeout(window.loadURL(url), LOAD_TIMEOUT_MS).catch(
      (error: unknown) => {
        // Una redirección o un recurso que falla no es que la página no cargó.
        if (window.webContents.getURL() === "about:blank") throw error
      }
    )
  }

  async function read(window = active()): Promise<PageSnapshot> {
    await settle(window)
    const result = (await window.webContents.executeJavaScriptInIsolatedWorld(
      WORLD,
      [{ code: SNAPSHOT_SCRIPT }]
    )) as PageSnapshot
    return result
  }

  async function element(window: BrowserWindow, ref: number) {
    const found = (await window.webContents.executeJavaScriptInIsolatedWorld(
      WORLD,
      [{ code: elementScript(ref) }]
    )) as {
      x: number
      y: number
      label: string
      password: boolean
      card: boolean
    } | null
    if (!found) {
      throw new Error(
        `No encontré el elemento ${ref}: la página cambió. Vuelve a leerla con browser_snapshot.`
      )
    }
    return found
  }

  return {
    async navigate({ url, query, newTab }) {
      const target = query
        ? `${SEARCH_URL}${encodeURIComponent(query)}`
        : normalizeUrl(url ?? "")
      if (!target)
        throw new Error("Falta la dirección o lo que hay que buscar.")
      const window =
        newTab || !current || current.isDestroyed() ? open() : current
      await load(window, target)
      return read(window)
    },
    snapshot: () => read(),
    async click(ref, confirm) {
      const window = active()
      const target = await element(window, ref)
      if (RISKY.test(target.label) && !confirm) {
        throw new Error(
          `El botón «${target.label}» puede pagar, enviar o borrar algo. Pregúntale a la persona y, si dice que sí, vuelve a llamar con confirm: true.`
        )
      }
      const contents = window.webContents
      const point = { x: Math.round(target.x), y: Math.round(target.y) }
      contents.sendInputEvent({ type: "mouseMove", ...point })
      contents.sendInputEvent({
        type: "mouseDown",
        button: "left",
        clickCount: 1,
        ...point
      })
      contents.sendInputEvent({
        type: "mouseUp",
        button: "left",
        clickCount: 1,
        ...point
      })
      await delay(600)
      return read(window)
    },
    async type(ref, text, submit) {
      const window = active()
      const target = await element(window, ref)
      if (target.password || target.card) {
        throw new Error(
          "Por seguridad no escribo contraseñas ni datos de tarjetas: pídele a la persona que lo escriba."
        )
      }
      const contents = window.webContents
      await contents.executeJavaScriptInIsolatedWorld(WORLD, [
        { code: focusScript(ref) }
      ])
      await contents.insertText(text)
      if (submit) {
        contents.sendInputEvent({ type: "keyDown", keyCode: "Enter" })
        contents.sendInputEvent({ type: "char", keyCode: "\r" })
        contents.sendInputEvent({ type: "keyUp", keyCode: "Enter" })
        await delay(800)
      }
      return read(window)
    },
    async scroll(direction) {
      const window = active()
      const code = {
        up: "scrollBy(0, -innerHeight * 0.85)",
        down: "scrollBy(0, innerHeight * 0.85)",
        top: "scrollTo(0, 0)",
        bottom: "scrollTo(0, document.documentElement.scrollHeight)"
      }[direction]
      await window.webContents.executeJavaScriptInIsolatedWorld(WORLD, [
        { code }
      ])
      await delay(300)
      return read(window)
    },
    async back() {
      const window = active()
      const history = window.webContents.navigationHistory
      if (!history.canGoBack()) throw new Error("No hay una página anterior.")
      history.goBack()
      await delay(800)
      return read(window)
    },
    tabs() {
      return windows.map((window, index) => ({
        index: index + 1,
        title: window.webContents.getTitle(),
        url: window.webContents.getURL(),
        active: window === current
      }))
    },
    async switchTab(index) {
      const window = windows[index - 1]
      if (!window) throw new Error(`No hay una pestaña ${index}.`)
      current = window
      window.showInactive()
      return read(window)
    },
    closeTab(index) {
      const window = index ? windows[index - 1] : active()
      if (!window) throw new Error(`No hay una pestaña ${index}.`)
      const closed = window.webContents.getTitle()
      window.destroy()
      return { closed, left: windows.length }
    },
    async screenshot() {
      const window = active()
      const image = await window.webContents.capturePage()
      const resized =
        image.getSize().width > 1600 ? image.resize({ width: 1600 }) : image
      const dir = path.join(app.getPath("userData"), "screens")
      mkdirSync(dir, { recursive: true })
      const name = `screen-${Date.now().toString(36)}.jpg`
      writeFileSync(path.join(dir, name), resized.toJPEG(80))
      const old = (await fs.readdir(dir))
        .filter((file) => file.startsWith("screen-"))
        .sort()
        .slice(0, -4)
      for (const file of old) await fs.rm(path.join(dir, file), { force: true })
      const size = resized.getSize()
      return { screenshot: name, size: `${size.width}x${size.height}` }
    },
    async wait(seconds) {
      await delay(seconds * 1000)
      return read()
    },
    async openForUser(url) {
      const target = url?.trim() ? normalizeUrl(url) : HOME_URL
      const window = open()
      window.show()
      window.focus()
      await load(window, target)
      return { url: window.webContents.getURL() }
    }
  }
}

/** El user agent sin las marcas de Electron y de May-O. */
function browserUserAgent(agent: string) {
  return agent
    .replace(/\s(Electron|may-o-desktop|May-O)\/\S+/gi, "")
    .replace(/\s+/g, " ")
}

function isWebUrl(url: string) {
  return /^https?:\/\//i.test(url) || url === "about:blank"
}

/** "wikipedia.org" → "https://wikipedia.org"; nada de file:, javascript:… */
function normalizeUrl(raw: string) {
  const text = raw.trim()
  if (!text) return ""
  const url = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`
  if (!/^https?:\/\//i.test(url)) {
    throw new Error("Solo abro páginas web (http o https).")
  }
  return new URL(url).toString()
}

/** Espera a que la página deje de cargar (con tope). */
async function settle(window: BrowserWindow) {
  const contents = window.webContents
  if (!contents.isLoading()) return
  await withTimeout(
    new Promise<void>((resolve) =>
      contents.once("did-stop-loading", () => resolve())
    ),
    LOAD_TIMEOUT_MS
  ).catch(() => {})
}

function withTimeout<T>(promise: Promise<T>, ms: number) {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(
        () => reject(new Error("La página tardó demasiado en cargar.")),
        ms
      )
    )
  ])
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// Lee la página: texto visible y elementos con número (data-mayo-ref).
const SNAPSHOT_SCRIPT = `(() => {
  const visible = (el) => {
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) return false
    const s = getComputedStyle(el)
    return s.visibility !== "hidden" && s.display !== "none" && s.opacity !== "0"
  }
  for (const el of document.querySelectorAll("[data-mayo-ref]")) el.removeAttribute("data-mayo-ref")
  const selector = 'a[href], button, input:not([type=hidden]), textarea, select, summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=checkbox], [role=radio], [role=option], [role=switch], [role=combobox], [role=searchbox], [role=textbox], [contenteditable=""], [contenteditable=true]'
  const lines = []
  let n = 0
  for (const el of document.querySelectorAll(selector)) {
    if (n >= ${MAX_ELEMENTS}) break
    if (!visible(el)) continue
    n += 1
    el.setAttribute("data-mayo-ref", String(n))
    const tag = el.tagName.toLowerCase()
    const type = (el.getAttribute("type") || "").toLowerCase()
    const role = el.getAttribute("role") || (tag === "a" ? "link" : tag === "input" ? (type || "text") : tag)
    const name = (el.getAttribute("aria-label") || el.innerText || el.getAttribute("placeholder") || el.getAttribute("title") || el.getAttribute("alt") || el.getAttribute("name") || (type === "submit" ? el.value : "") || "").replace(/\\s+/g, " ").trim().slice(0, 80)
    let line = "[" + n + "] " + role + ' "' + name + '"'
    if ((tag === "input" || tag === "textarea") && type !== "password" && el.value) line += ' = "' + String(el.value).slice(0, 40) + '"'
    if (tag === "select" && el.selectedOptions[0]) line += ' = "' + el.selectedOptions[0].text.slice(0, 40) + '"'
    if (el.checked) line += " (marcado)"
    if (el.disabled) line += " (desactivado)"
    lines.push(line)
  }
  const text = (document.body ? document.body.innerText : "").replace(/\\n{3,}/g, "\\n\\n").trim()
  const max = Math.max(1, document.documentElement.scrollHeight - innerHeight)
  return {
    title: document.title,
    url: location.href,
    text: text.length > ${MAX_TEXT} ? text.slice(0, ${MAX_TEXT}) + "…" : text,
    elements: lines.join("\\n"),
    scrolled: Math.round((scrollY / max) * 100) + "%"
  }
})()`

// Dónde hacer clic en el elemento `ref` (lo trae a la vista primero).
function elementScript(ref: number) {
  return `(() => {
    const el = document.querySelector('[data-mayo-ref="${ref}"]')
    if (!el) return null
    el.scrollIntoView({ block: "center", inline: "center" })
    const r = el.getBoundingClientRect()
    const type = (el.getAttribute("type") || "").toLowerCase()
    const auto = (el.getAttribute("autocomplete") || "").toLowerCase()
    const label = (el.getAttribute("aria-label") || el.innerText || el.value || el.getAttribute("title") || "").replace(/\\s+/g, " ").trim().slice(0, 80)
    return {
      x: r.left + r.width / 2,
      y: r.top + r.height / 2,
      label,
      password: type === "password",
      card: auto.startsWith("cc-")
    }
  })()`
}

// Pone el cursor en el campo `ref` y selecciona lo que tenía (se reemplaza).
function focusScript(ref: number) {
  return `(() => {
    const el = document.querySelector('[data-mayo-ref="${ref}"]')
    if (!el) return false
    el.focus()
    if (typeof el.select === "function") el.select()
    else if (el.isContentEditable) document.execCommand("selectAll")
    return true
  })()`
}
