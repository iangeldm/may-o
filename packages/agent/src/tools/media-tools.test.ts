import type { Tool } from "ai"
import { MockImageModelV4, MockLanguageModelV4 } from "ai/test"
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { workTools } from "./work-tools"

/* vision_analyze e image_generate con modelos falsos, en una carpeta temporal. */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-media-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const USAGE = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 }
}
// Un PNG de 1×1 píxel.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
)

function tools(options: Partial<Parameters<typeof workTools>[0]> = {}) {
  return workTools({
    workspace: root,
    mode: "auto",
    allowed: new Set(),
    ...options
  })
}

async function call(item: Tool | undefined, input: Record<string, unknown>) {
  if (!item?.execute) throw new Error("no está la herramienta")
  return item.execute(
    input as never,
    {
      toolCallId: "1",
      messages: [],
      context: {}
    } as never
  )
}

describe("vision_analyze", () => {
  it("manda la imagen y la pregunta al modelo y devuelve solo la respuesta", async () => {
    writeFileSync(path.join(root, "captura.png"), PNG)
    const seen: unknown[] = []
    const model = new MockLanguageModelV4({
      doGenerate: async (options) => {
        seen.push(options.prompt)
        return {
          content: [{ type: "text", text: "Un punto rojo." }],
          finishReason: { unified: "stop", raw: "stop" },
          usage: USAGE,
          warnings: []
        }
      }
    })
    const output = await call(tools({ vision: () => model }).vision_analyze, {
      path: "captura.png",
      question: "¿Qué hay?"
    })
    expect(output).toEqual({
      path: path.join(root, "captura.png"),
      answer: "Un punto rojo."
    })
    const prompt = JSON.stringify(seen[0])
    expect(prompt).toContain("¿Qué hay?")
    expect(prompt).toContain("image/png")
  })

  it("no existe sin modelo y rechaza lo que no es imagen", async () => {
    expect(tools().vision_analyze).toBeUndefined()
    writeFileSync(path.join(root, "nota.txt"), "hola")
    const model = new MockLanguageModelV4()
    await expect(
      call(tools({ vision: () => model }).vision_analyze, {
        path: "nota.txt",
        question: "?"
      })
    ).rejects.toThrow(/png, jpg/)
  })
})

describe("image_generate", () => {
  const images = {
    id: "openai:gpt-image-1",
    model: new MockImageModelV4({
      doGenerate: async () => ({
        images: [new Uint8Array(PNG)],
        warnings: [],
        response: { timestamp: new Date(), modelId: "gpt-image-1", headers: {} }
      })
    })
  }

  it("guarda la imagen con un nombre sacado del pedido", async () => {
    const output = (await call(tools({ images }).image_generate, {
      prompt: "Un gato astronauta, estilo acuarela",
      aspectRatio: "1:1"
    })) as { path: string; mediaType: string; model: string }
    expect(output.path).toBe(
      path.join(
        root,
        "imagenes-generadas",
        "un-gato-astronauta-estilo-acuarela.png"
      )
    )
    expect(output.mediaType).toBe("image/png")
    expect(output.model).toBe("openai:gpt-image-1")
    expect(readFileSync(output.path)).toEqual(PNG)
  })

  it("no pisa una anterior con el mismo nombre y respeta la ruta pedida", async () => {
    const again = (await call(tools({ images }).image_generate, {
      prompt: "Un gato astronauta, estilo acuarela",
      aspectRatio: "1:1"
    })) as { path: string }
    expect(again.path).toMatch(/acuarela-2\.png$/)
    const chosen = (await call(tools({ images }).image_generate, {
      prompt: "logo",
      path: "marca/logo.png",
      aspectRatio: "1:1"
    })) as { path: string }
    expect(chosen.path).toBe(path.join(root, "marca", "logo.png"))
    expect(existsSync(chosen.path)).toBe(true)
  })

  it("no existe sin modelo de imágenes", () => {
    expect(tools().image_generate).toBeUndefined()
  })
})
