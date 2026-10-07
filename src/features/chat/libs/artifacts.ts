// Copiado de may-o/src/features/chat/libs/artifacts.ts (scripts/sync-shared.mjs). No editar aquí.
import { getToolOrDynamicToolName, isToolUIPart } from "ai"
import { marked } from "marked"
import type { ChatMessage } from "../types"

/*
 * Un artefacto es algo completo que la IA entrega para verlo aparte: una
 * página (html) o un documento (markdown). Llega de dos formas y las dos se
 * guardan con el mensaje:
 * - los modelos que usan herramientas llaman a `artifact` (`artifact-tool.ts`);
 * - los demás lo escriben en el texto:
 *     <artifact type="html" title="Landing de una cafetería">…</artifact>
 */

const OPEN_TAG = "<artifact"
const CLOSE_TAG = "</artifact>"

// localStorage en memoria: en el iframe aislado el real lanza un error.
const STORAGE_SHIM = `<script>(function(){function memory(){var d={};return{getItem:function(k){return k in d?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}["localStorage","sessionStorage"].forEach(function(name){try{window[name].getItem("")}catch(e){try{Object.defineProperty(window,name,{value:memory()})}catch(e2){}}})})()</script>`

// Un documento se ve como una hoja: blanca y en negro, sea cual sea el tema.
const SHEET_CSS = `
:root { color-scheme: light }
* { box-sizing: border-box }
html { background: #e8e8e8 }
body { max-width: 21cm; min-height: 29.7cm; margin: 24px auto; padding: 2cm; background: #fff; color: #111;
  box-shadow: 0 1px 4px rgb(0 0 0 / 0.15); font: 11pt/1.55 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif }
@media (max-width: 640px) { body { min-height: 100vh; margin: 0; padding: 20px; box-shadow: none } }
@media print { html { background: none } body { max-width: none; min-height: 0; margin: 0; padding: 0; box-shadow: none } }
@page { margin: 2cm }
h1 { font-size: 22pt; margin: 0 0 12pt } h2 { font-size: 16pt; margin: 18pt 0 8pt }
h3 { font-size: 13pt; margin: 14pt 0 6pt } p, ul, ol { margin: 0 0 8pt }
table { width: 100%; border-collapse: collapse; margin: 0 0 10pt; page-break-inside: avoid }
th, td { border: 1px solid #bbb; padding: 4pt 6pt; text-align: left; vertical-align: top }
th { background: #f0f0f0 }
code { font-family: Consolas, monospace; font-size: 10pt; background: #f3f3f3; padding: 0 2pt }
pre { background: #f3f3f3; padding: 8pt; white-space: pre-wrap; page-break-inside: avoid }
pre code { padding: 0 }
blockquote { margin: 0 0 8pt; padding-left: 10pt; border-left: 3px solid #ccc; color: #444 }
a { color: #1a4fd6 } img { max-width: 100% } hr { border: 0; border-top: 1px solid #ccc }`

export interface Artifact {
  /** `<id del mensaje>:<parte>:<n>` o el de la llamada: no cambia al recargar. */
  id: string
  type: "html" | "markdown"
  title: string
  content: string
  /** `false` mientras la IA todavía lo escribe. */
  complete: boolean
}

type Segment =
  { kind: "text"; text: string } | { kind: "artifact"; artifact: Artifact }

/**
 * Separa el texto de una respuesta en trozos de texto y artefactos. `done`:
 * la respuesta ya terminó, así que un artefacto sin cerrar también está listo.
 */
export function splitArtifacts(
  text: string,
  idPrefix: string,
  done = false
): Segment[] {
  const segments: Segment[] = []
  let rest = wrapLoosePage(text)
  let count = 0

  while (rest) {
    const start = rest.indexOf(OPEN_TAG)
    const tagEnd = start === -1 ? -1 : rest.indexOf(">", start)

    // Sin etiqueta completa, lo que queda es texto (sin un "<artif" a medias).
    if (start === -1 || tagEnd === -1) {
      pushText(segments, withoutPartialTag(rest, OPEN_TAG))
      break
    }

    pushText(segments, rest.slice(0, start))
    const body = rest.slice(tagEnd + 1)
    const end = body.indexOf(CLOSE_TAG)
    const attributes = readAttributes(rest.slice(start, tagEnd))

    segments.push({
      kind: "artifact",
      artifact: {
        id: `${idPrefix}:${count++}`,
        type: attributes.type === "markdown" ? "markdown" : "html",
        title: attributes.title?.trim() || "Sin título",
        content: cleanContent(
          end === -1 ? withoutPartialTag(body, CLOSE_TAG) : body.slice(0, end)
        ),
        complete: end !== -1 || done
      }
    })
    rest = end === -1 ? "" : body.slice(end + CLOSE_TAG.length)
  }

  return segments
}

/** ¿Es una llamada a la herramienta `artifact`? */
export function isArtifactCall(part: ChatMessage["parts"][number]): boolean {
  return isToolUIPart(part) && getToolOrDynamicToolName(part) === "artifact"
}

/**
 * El artefacto de una llamada a `artifact`; `null` si es otra parte o si la
 * llamada terminó sin contenido (el modelo la repite).
 */
export function toolArtifact(
  part: ChatMessage["parts"][number]
): Artifact | null {
  if (!isToolUIPart(part) || !isArtifactCall(part)) return null
  // Mientras llega, `input` trae solo lo que ya se escribió.
  const input = (part.input ?? {}) as Partial<
    Record<"type" | "title" | "content", string>
  >
  const content = cleanContent(input.content ?? "")
  const complete = part.state !== "input-streaming"
  if (complete && !content) return null

  return {
    id: part.toolCallId,
    type: input.type === "markdown" ? "markdown" : "html",
    title: input.title?.trim() || "Sin título",
    content,
    complete
  }
}

/** Todos los artefactos de una respuesta, en orden. */
export function messageArtifacts(message: ChatMessage): Artifact[] {
  return message.parts.flatMap((part, index) => {
    if (part.type !== "text") {
      const artifact = toolArtifact(part)
      return artifact ? [artifact] : []
    }
    return splitArtifacts(
      part.text,
      `${message.id}:${index}`,
      part.state !== "streaming"
    ).flatMap((segment) =>
      segment.kind === "artifact" ? [segment.artifact] : []
    )
  })
}

/** Todos los artefactos de la conversación, en orden (para el panel). */
export function chatArtifacts(messages: ChatMessage[]): Artifact[] {
  return messages.flatMap((message) =>
    message.role === "assistant" ? messageArtifacts(message) : []
  )
}

/** El texto sin el código de sus artefactos (para leerlo en voz alta). */
export function withoutArtifacts(text: string): string {
  return splitArtifacts(text, "", true)
    .map((segment) =>
      segment.kind === "text" ? segment.text : `${segment.artifact.title}.`
    )
    .join("\n")
}

/**
 * La página que muestra el iframe (y la que se imprime como PDF): la del
 * modelo con `localStorage` en memoria, o el documento como una hoja.
 */
export function artifactPage(artifact: Artifact): string {
  if (artifact.type === "markdown") {
    const body = marked.parse(artifact.content, { async: false, gfm: true })
    return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${escapeHtml(artifact.title)}</title><base target="_blank"><style>${SHEET_CSS}</style></head><body>${body}</body></html>`
  }

  // Dentro de <head> o tras el doctype: antes, la página cae en modo quirks.
  const html = artifact.content
  const anchor =
    html.match(/<head[^>]*>/i) ?? html.match(/^\s*<!doctype[^>]*>/i)
  if (!anchor || anchor.index === undefined) return STORAGE_SHIM + html
  const at = anchor.index + anchor[0].length
  return html.slice(0, at) + STORAGE_SHIM + html.slice(at)
}

/** "Landing de café" → "landing-de-cafe.html" (o con la extensión que se pida). */
export function artifactFileName(
  artifact: Artifact,
  extension = artifact.type === "html" ? "html" : "md"
): string {
  const slug = artifact.title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
  return `${slug || "artefacto"}.${extension}`
}

/*
 * Una página completa que el modelo escribió sin la etiqueta <artifact>: en un
 * bloque ```html (con <!DOCTYPE> o <html>) o suelta en el texto (desde
 * <!DOCTYPE>/<html>, o desde donde empieza el HTML si trae <style>, <script>
 * o <canvas>). Se envuelve en la etiqueta para que se abra en el panel; los
 * ejemplos cortos de código siguen en el chat.
 */
function wrapLoosePage(text: string): string {
  if (text.includes(OPEN_TAG)) return text

  const fence = /```html[^\n]*\n/i.exec(text)
  if (fence) {
    const from = fence.index + fence[0].length
    const close = text.indexOf("\n```", from)
    const body = close === -1 ? text.slice(from) : text.slice(from, close)
    if (!/<!doctype html|<html[\s>]/i.test(body)) return text
    return wrapPage(text, fence.index, from, close, close + 4)
  }

  // Sin los bloques y el código `en línea`, para no confundir un ejemplo.
  const visible = text
    .replace(/```[\s\S]*?(```|$)/g, (block) => " ".repeat(block.length))
    .replace(/`[^`\n]*`/g, (code) => " ".repeat(code.length))
  let start = visible.search(/<!doctype html|<html[\s>]/i)
  if (start === -1) {
    const code = visible.search(/<(style|script|canvas)[\s>]/i)
    if (code === -1) return text
    start = htmlBlockStart(visible, code)
  }
  const closing = /<\/html>/i.exec(visible.slice(start))
  const end = closing ? start + closing.index + closing[0].length : -1
  return wrapPage(text, start, start, end, end)
}

// El texto con la página [from, to) envuelta en <artifact>; `to` -1 = hasta el final.
function wrapPage(
  text: string,
  cut: number,
  from: number,
  to: number,
  after: number
): string {
  const body = to === -1 ? text.slice(from) : text.slice(from, to)
  const title = pageTitle(body, text.slice(0, cut)).replace(/"/g, "'")
  const tail = to === -1 ? "" : CLOSE_TAG + text.slice(after)
  return `${text.slice(0, cut)}${OPEN_TAG} type="html" title="${title}">${body}${tail}`
}

// Sube desde la línea con <style>/<script> mientras las líneas sean HTML.
function htmlBlockStart(text: string, index: number): number {
  let start = text.lastIndexOf("\n", index) + 1
  while (start > 0) {
    const previous = text.lastIndexOf("\n", start - 2) + 1
    const line = text.slice(previous, start - 1).trim()
    if (line !== "" && !line.startsWith("<")) break
    start = previous
  }
  return start
}

// El <title> de la página, o el último título de Markdown antes de ella.
function pageTitle(page: string, before: string): string {
  const title = /<title>([^<]+)<\/title>/i.exec(page)?.[1]?.trim()
  if (title) return title
  const heading = [...before.matchAll(/^#{1,4}\s+(.+)$/gm)].at(-1)?.[1]
  return (
    heading
      ?.replace(/^artefacto:\s*/i, "")
      .replace(/[*_`]/g, "")
      .trim() || "Página"
  )
}

function pushText(segments: Segment[], text: string) {
  if (text.trim()) segments.push({ kind: "text", text })
}

// title="…" type="…" de la etiqueta de apertura.
function readAttributes(tag: string): Record<string, string> {
  return Object.fromEntries(
    [...tag.matchAll(/(\w+)\s*=\s*"([^"]*)"/g)].map(([, key, value]) => [
      key,
      value
    ])
  )
}

// Mientras llega el streaming, el final puede ser "<artif" o "</arti".
function withoutPartialTag(text: string, tag: string): string {
  const last = text.lastIndexOf("<")
  if (last === -1) return text
  const tail = text.slice(last)
  const partial =
    tag.startsWith(tail) || (tail.startsWith(tag) && !tail.includes(">"))
  return partial ? text.slice(0, last) : text
}

// Algunos modelos meten el contenido en un bloque ``` aunque no se les pida.
function cleanContent(content: string): string {
  return content
    .trim()
    .replace(/^```[\w-]*\n/, "")
    .replace(/\n?```$/, "")
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}
