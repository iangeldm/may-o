import { type ToolSet, tool } from "ai"
import { z } from "zod"
import { SITE } from "@/config/site"
import { guardedFetch, readTextLimited } from "@/libs/net/network-guard"

/** Leer una página pública y la fecha y hora. Solo leen: no piden permiso. */
export function webTools(): ToolSet {
  return {
    read_url: tool({
      description:
        "Lee una página web pública y devuelve su texto. Úsala cuando la persona comparte un enlace o pide información de una página concreta.",
      inputSchema: z.object({
        url: z.string().describe("La dirección completa, con https://")
      }),
      execute: async ({ url }) => readPage(url)
    }),
    web_search: tool({
      description:
        "Busca en internet (DuckDuckGo) y devuelve los primeros resultados con título, enlace y resumen. Úsala para datos actuales (noticias, precios, horarios, clima); después lee la página que sirva con read_url.",
      inputSchema: z.object({
        query: z.string().min(2).max(300).describe("Lo que hay que buscar")
      }),
      execute: async ({ query }) => searchWeb(query)
    }),
    current_datetime: tool({
      description:
        "Devuelve la fecha y la hora actuales. Úsala para preguntas sobre hoy, mañana, qué día es o cuánto falta para algo.",
      inputSchema: z.object({}),
      execute: async () => ({
        now: new Date().toLocaleString(SITE.site.locale, {
          timeZone: SITE.site.timezone,
          dateStyle: "full",
          timeStyle: "short"
        }),
        timezone: SITE.site.timezone
      })
    })
  }
}

/** El texto de una página (HTML sin etiquetas), recortado. */
async function readPage(url: string) {
  try {
    const response = await guardedFetch(url, {
      headers: { Accept: "text/html, text/plain;q=0.9" },
      signal: AbortSignal.timeout(SITE.ai.mcpTimeoutMs)
    })
    if (!response.ok) {
      return { error: `La página respondió con el error ${response.status}.` }
    }
    const raw = await readTextLimited(response, SITE.ai.readUrlMaxBytes)
    const type = response.headers.get("content-type") ?? ""
    const text = type.includes("html") ? htmlToText(raw) : raw
    return { url, text: text.slice(0, SITE.ai.readUrlChars) }
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "No pudimos leer la página."
    }
  }
}

const SEARCH_RESULTS = 6

/** Los primeros resultados de DuckDuckGo (su versión HTML, sin clave). */
async function searchWeb(query: string) {
  try {
    const response = await guardedFetch(
      `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&kl=es-es`,
      {
        headers: { Accept: "text/html", "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(SITE.ai.mcpTimeoutMs)
      }
    )
    if (!response.ok) {
      return { error: `El buscador respondió con el error ${response.status}.` }
    }
    const results = parseSearchResults(
      await readTextLimited(response, SITE.ai.readUrlMaxBytes)
    ).slice(0, SEARCH_RESULTS)
    return results.length > 0
      ? { query, results }
      : { query, results, note: "Sin resultados." }
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : "No pudimos buscar en internet."
    }
  }
}

/** Título, enlace y resumen de cada resultado del HTML de DuckDuckGo. */
export function parseSearchResults(html: string) {
  const results: { title: string; url: string; snippet: string }[] = []
  const blocks = html.split(/class="result__body"|class="result results_links/)
  for (const block of blocks.slice(1)) {
    const link =
      /class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(block)
    if (!link) continue
    const snippet =
      /class="result__snippet"[^>]*>([\s\S]*?)<\/(a|div|td)>/.exec(
        block
      )?.[1] ?? ""
    const url = realUrl(link[1])
    if (!url || url.includes("duckduckgo.com/y.js")) continue
    results.push({
      title: htmlToText(unbold(link[2])),
      url,
      snippet: htmlToText(unbold(snippet)).slice(0, 300)
    })
  }
  return results
}

/** Los enlaces de DuckDuckGo pasan por //duckduckgo.com/l/?uddg=<real>. */
function realUrl(href: string) {
  const clean = href.replace(/&amp;/g, "&")
  const target = /[?&]uddg=([^&]+)/.exec(clean)?.[1]
  const url = target ? decodeURIComponent(target) : clean
  return /^https?:\/\//.test(url) ? url : ""
}

/** Quita scripts, estilos y etiquetas; deja párrafos legibles. */
function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|h[1-6]|li|tr|br|section|article)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim()
}

// DuckDuckGo resalta lo buscado con <b> en medio de las palabras.
function unbold(html: string) {
  return html.replace(/<\/?b>/gi, "")
}
