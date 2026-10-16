/*
 * Lo que el navegador de Mayo corre dentro de la página, siempre en un mundo
 * aislado (la página no puede cambiarlo). Los mismos textos sirven en
 * Electron y en Chrome.
 */

const MAX_TEXT = 5000
const MAX_ELEMENTS = 150
const INTERACTIVE =
  'a[href], button, input:not([type=hidden]), textarea, select, summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=checkbox], [role=radio], [role=option], [role=switch], [role=combobox], [role=searchbox], [role=textbox], [contenteditable=""], [contenteditable=true]'
const MARKS_ID = "__mayo_marks"

export interface PageSnapshot {
  title: string
  url: string
  text: string
  elements: string
  scrolled: string
  /** Avisos que mostró la página o el diálogo que espera respuesta. */
  dialog?: string
}

export interface ElementTarget {
  x: number
  y: number
  label: string
  password: boolean
  card: boolean
}

// Lee la página: texto visible y elementos con número (data-mayo-ref).
export const SNAPSHOT_SCRIPT = `(() => {
  const visible = (el) => {
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) return false
    const s = getComputedStyle(el)
    return s.visibility !== "hidden" && s.display !== "none" && s.opacity !== "0"
  }
  for (const el of document.querySelectorAll("[data-mayo-ref]")) el.removeAttribute("data-mayo-ref")
  const lines = []
  let n = 0
  for (const el of document.querySelectorAll('${INTERACTIVE}')) {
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
export function elementScript(ref: number) {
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

// Qué hay en un punto de la página (para el clic por coordenadas).
export function pointScript(x: number, y: number) {
  return `(() => {
    const hit = document.elementFromPoint(${x}, ${y})
    if (!hit) return null
    const el = hit.closest('${INTERACTIVE}') || hit
    const label = (el.getAttribute("aria-label") || el.innerText || el.value || el.getAttribute("title") || el.getAttribute("alt") || "").replace(/\\s+/g, " ").trim().slice(0, 80)
    return { x: ${x}, y: ${y}, label, password: false, card: false }
  })()`
}

// Pone el cursor en el campo `ref` y selecciona lo que tenía (se reemplaza).
export function focusScript(ref: number) {
  return `(() => {
    const el = document.querySelector('[data-mayo-ref="${ref}"]')
    if (!el) return false
    el.focus()
    if (typeof el.select === "function") el.select()
    else if (el.isContentEditable) document.execCommand("selectAll")
    return true
  })()`
}

export const VIEWPORT_SCRIPT = `({ width: innerWidth, height: innerHeight })`

export const SCROLL_SCRIPTS = {
  up: "scrollBy(0, -innerHeight * 0.85)",
  down: "scrollBy(0, innerHeight * 0.85)",
  top: "scrollTo(0, 0)",
  bottom: "scrollTo(0, document.documentElement.scrollHeight)"
} as const

/*
 * Para mirar la página: dibuja el número de cada elemento (los de
 * SNAPSHOT_SCRIPT) encima de la página, así el modelo ve la imagen y sabe
 * qué número usar en browser_click. Se quita después de la captura.
 */
export const MARKS_SCRIPT = `(() => {
  document.getElementById("${MARKS_ID}")?.remove()
  const layer = document.createElement("div")
  layer.id = "${MARKS_ID}"
  layer.style.cssText = "all: initial !important; position: fixed !important; inset: 0 !important; pointer-events: none !important; z-index: 2147483647 !important"
  for (const el of document.querySelectorAll("[data-mayo-ref]")) {
    const r = el.getBoundingClientRect()
    if (r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) continue
    const box = document.createElement("div")
    box.style.cssText = "all: initial !important; position: fixed !important; box-sizing: border-box !important; border: 2px solid #e11d48 !important; left: " + r.left + "px !important; top: " + r.top + "px !important; width: " + r.width + "px !important; height: " + r.height + "px !important"
    const tag = document.createElement("span")
    tag.textContent = el.getAttribute("data-mayo-ref")
    tag.style.cssText = "all: initial !important; position: absolute !important; left: -2px !important; top: -16px !important; background: #e11d48 !important; color: #fff !important; font: bold 11px/14px system-ui, sans-serif !important; padding: 0 3px !important; border-radius: 2px !important"
    if (r.top < 16) tag.style.setProperty("top", "0px", "important")
    box.appendChild(tag)
    layer.appendChild(box)
  }
  document.documentElement.appendChild(layer)
  return layer.childElementCount
})()`

export const UNMARK_SCRIPT = `document.getElementById("${MARKS_ID}")?.remove()`
