import { type ToolCallRepairFunction, type ToolSet, tool } from "ai"
import "server-only"
import { z } from "zod"

/*
 * Cómo pide el modelo un artefacto (ver `artifacts.ts`). Los modelos que usan
 * herramientas llaman a `artifact`: si solo se les describe una etiqueta, la
 * toman por herramienta y la llaman igual. Los demás escriben la etiqueta
 * <artifact> en el texto. Las dos formas se ven igual en el chat.
 */

const WHEN = `Artefactos (páginas, juegos y documentos completos):
Cuando la persona pida algo completo y autónomo para ver, usar o guardar —una
página web o landing, un juego, una app o herramienta interactiva, una
visualización, o un documento largo (informe, artículo, CV, plan)— entrégalo
como artefacto: se abre en un panel con vista previa y código.
- Página, juego o app: type "html", un solo archivo HTML completo, con su CSS y
  su JavaScript dentro. Puedes cargar librerías desde https://cdn.jsdelivr.net
  o https://cdnjs.cloudflare.com. No uses archivos locales: para imágenes usa
  SVG, CSS o emojis. Que se vea bien en celular y en escritorio.
- Documento: type "markdown". También sirve cuando la persona pide un PDF o un
  Word: desde el panel se descarga en esos formatos (no digas que no puedes).
- Un título corto y un solo artefacto por respuesta. Escribe una frase antes y,
  si ayuda, una breve después; no repitas el contenido fuera del artefacto.
- Para cambiarlo, entrégalo de nuevo completo con el mismo título.
- Créalo tú mismo como artefacto: no uses otras herramientas (Canva, Figma u
  otros servicios) para hacer la página o el documento, salvo que la persona
  lo pida con ese servicio.
- No lo uses para ejemplos de código, fragmentos, scripts, comandos,
  explicaciones o respuestas cortas: eso va como siempre, en Markdown.`

const WITH_TOOL = `Para entregarlo, llama a la herramienta "artifact" (type, title, content).`

const WITH_TAG = `Para entregarlo, escríbelo en tu respuesta dentro de esta etiqueta (es texto,
no una herramienta), sin bloque de código alrededor:

<artifact type="html" title="Landing de una cafetería">
<!DOCTYPE html>
<html lang="es">…</html>
</artifact>`

/** Las instrucciones de artefactos, según si el modelo usa herramientas. */
export function artifactPrompt(withTool: boolean): string {
  return `${WHEN}\n${withTool ? WITH_TOOL : WITH_TAG}`
}

// Si el modelo llama sin el archivo, se le pide de nuevo (en vez de fallar).
const MISSING_CONTENT =
  "No llegó el contenido. Llama otra vez a artifact con type, title y content (el archivo completo). Si es muy largo, hazlo más corto."

/**
 * La herramienta `artifact`: el panel la dibuja mientras llega. Tolera
 * campos que faltan (`.catch`): una llamada incompleta no rompe la respuesta.
 */
export function artifactTool(): ToolSet {
  return {
    artifact: tool({
      description:
        "Muestra a la persona una página, juego, app o documento completo en un panel con vista previa. Solo para entregables completos, no para ejemplos de código. content es obligatorio.",
      inputSchema: z.object({
        type: z
          .enum(["html", "markdown"])
          .catch("html")
          .describe("html: un archivo HTML completo; markdown: un documento."),
        title: z.string().catch("").describe("Título corto."),
        content: z.string().catch("").describe("El archivo completo.")
      }),
      execute: async ({ content }) =>
        content.trim()
          ? "Listo: la persona ya lo ve en el panel."
          : MISSING_CONTENT
    })
  }
}

/**
 * Para `streamText`: si los argumentos de `artifact` llegan ilegibles (p. ej.
 * cortados por el límite de tokens), cuentan como vacíos y el modelo reintenta.
 */
export const repairArtifactCall: ToolCallRepairFunction<ToolSet> = async ({
  toolCall
}) => (toolCall.toolName === "artifact" ? { ...toolCall, input: "{}" } : null)
