import type { ImageModelV4, LanguageModelV4 } from "@ai-sdk/provider"
import { type ToolSet, generateImage, generateText, tool } from "ai"
import { existsSync } from "node:fs"
import { mkdir, readFile, stat, writeFile } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import type { WorkAction } from "../permissions/approval"
import type { ResolvedPath } from "../permissions/path-policy"
import { WorkError } from "./fs/fs-ops"

/*
 * Imágenes de este equipo:
 *
 *   vision_analyze   un modelo que ve mira una imagen local y responde la
 *                    pregunta. Sirve aunque el modelo de la conversación no vea
 *                    imágenes, y solo deja la respuesta en el contexto (fs_read
 *                    deja la imagen entera en cada paso).
 *   image_generate   crea una imagen con un modelo de imágenes y la guarda.
 *
 * Cada una existe solo si la cara le da su modelo (`AgentHost.visionModel`,
 * `AgentHost.imageModel`).
 */

export const IMAGE_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp"
}
const MAX_IMAGE_BYTES = 5_000_000
const EXTENSIONS: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif"
}
const DEFAULT_QUESTION =
  "Describe la imagen con detalle, incluido todo el texto que se lea."

/** Una imagen que se puede mandar a un modelo (tipo conocido, ≤ 5 MB). */
export async function readImage(file: string, mediaType: string) {
  const info = await stat(file)
  if (info.size > MAX_IMAGE_BYTES) {
    throw new WorkError("La imagen pesa más de 5 MB: no la puedo ver.")
  }
  return { path: file, image: true, mediaType, bytes: info.size }
}

export interface MediaToolsInput {
  /** Ver `AgentHost.visionModel`. */
  vision?: () => LanguageModelV4
  /** Ver `AgentHost.imageModel`. */
  images?: { model: ImageModelV4; id: string }
  /** Sin carpeta de trabajo las imágenes nuevas van a Imágenes/May-O. */
  workspace: string | null
  pathArg: z.ZodString
  where: (raw: string) => ResolvedPath
  ask: <A>(
    name: string,
    describe: (args: A) => [WorkAction, string]
  ) => (args: unknown) => boolean
  allow: (name: string, action: WorkAction, subject: string) => void
  run: <T>(work: () => Promise<T>) => Promise<T>
  /** Guarda cómo estaba antes de cambiarlo (Deshacer). */
  save: (target: string) => Promise<unknown>
  record: (kind: string, detail: string, undoable: boolean) => void
}

export function mediaTools(input: MediaToolsInput): ToolSet {
  const { vision, images, where, ask, allow, run, pathArg } = input

  /** Dónde se guarda una imagen nueva (el nombre sale del pedido). */
  const imageTarget = (raw: string | undefined, prompt: string) => {
    if (raw) return where(raw)
    const base = path.join(
      input.workspace ? "imagenes-generadas" : "imagenes/May-O",
      `${slugOf(prompt)}.png`
    )
    let candidate = where(base)
    for (let n = 2; existsSync(candidate.path) && n < 100; n += 1) {
      candidate = where(base.replace(/\.png$/, `-${n}.png`))
    }
    return candidate
  }
  const createAction = (target: ResolvedPath): [WorkAction, string] => [
    existsSync(target.path)
      ? { kind: "write", targets: [target] }
      : { kind: "create", target },
    target.path
  ]

  return {
    ...(vision && {
      vision_analyze: tool({
        description:
          "Mira una imagen de este equipo (png, jpg, gif o webp, hasta 5 MB) y responde `question` sobre ella: qué muestra, el texto que tiene, el error de una captura, los datos de un gráfico. Solo vuelve la respuesta (más liviano que abrirla con fs_read).",
        inputSchema: z.object({
          path: pathArg,
          question: z.string().min(1).max(2000).default(DEFAULT_QUESTION)
        }),
        needsApproval: ask(
          "vision_analyze",
          ({ path: raw }: { path: string }) => {
            const target = where(raw)
            return [{ kind: "read", target }, target.path]
          }
        ),
        execute: ({ path: raw, question }, { abortSignal }) =>
          run(async () => {
            const target = where(raw)
            allow("vision_analyze", { kind: "read", target }, target.path)
            const mediaType =
              IMAGE_TYPES[path.extname(target.path).toLowerCase()]
            if (!mediaType) {
              throw new WorkError("Solo veo imágenes png, jpg, gif o webp.")
            }
            await readImage(target.path, mediaType)
            const data = await readFile(target.path)
            const result = await generateText({
              model: vision(),
              abortSignal,
              maxOutputTokens: 1500,
              messages: [
                {
                  role: "user",
                  content: [
                    { type: "text", text: question },
                    { type: "file", mediaType, data }
                  ]
                }
              ]
            })
            const answer = result.text.trim()
            if (!answer)
              throw new WorkError("El modelo no dijo nada de la imagen.")
            return {
              path: target.path,
              answer,
              // Fuera del proyecto (Descargas, un adjunto): datos de afuera.
              ...(!target.inside && { externo: true as const })
            }
          })
      })
    }),
    ...(images && {
      image_generate: tool({
        description:
          "Crea una imagen a partir de `prompt` y la guarda en `path` (por defecto en imagenes-generadas/ de la carpeta de trabajo, o en Imágenes/May-O). Describe el tema, el estilo, el encuadre, la luz y los colores; los textos dentro de la imagen, entre comillas. `aspectRatio` cambia la forma.",
        inputSchema: z.object({
          prompt: z.string().min(3).max(4000),
          path: pathArg.optional(),
          aspectRatio: z
            .enum(["1:1", "16:9", "9:16", "4:3", "3:4"])
            .default("1:1")
        }),
        needsApproval: ask(
          "image_generate",
          ({ path: raw, prompt }: { path?: string; prompt: string }) =>
            createAction(imageTarget(raw, prompt))
        ),
        execute: ({ prompt, path: raw, aspectRatio }, { abortSignal }) =>
          run(async () => {
            const target = imageTarget(raw, prompt)
            const [action, subject] = createAction(target)
            allow("image_generate", action, subject)
            const { image } = await generateImage({
              model: images.model,
              prompt,
              aspectRatio,
              abortSignal
            })
            const extension = EXTENSIONS[image.mediaType] ?? ".png"
            // La extensión que pidió el modelo puede no ser la que llegó.
            const file = target.path.replace(/\.[a-z0-9]+$/i, "") + extension
            await input.save(file)
            await mkdir(path.dirname(file), { recursive: true })
            await writeFile(file, image.uint8Array)
            input.record("image", path.basename(file), true)
            return {
              path: file,
              mediaType: image.mediaType,
              bytes: image.uint8Array.byteLength,
              model: images.id
            }
          })
      })
    })
  }
}

/** «Un gato astronauta, estilo acuarela» → "un-gato-astronauta-estilo". */
function slugOf(prompt: string) {
  const words = prompt
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 5)
  return words.join("-") || "imagen"
}
