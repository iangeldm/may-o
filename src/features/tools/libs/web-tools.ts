import { type ToolSet, tool } from "ai"
import "server-only"
import { z } from "zod"
import { SITE } from "@/config/site"
import { guardedFetch } from "@/libs/mcp/network-guard"

/**
 * Herramientas de May-O que sirven en cualquier conversación: leer una
 * página pública y saber la fecha y la hora. Solo leen, así que no piden
 * permiso.
 */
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
    const raw = await response.text()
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
