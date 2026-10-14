import { isStepCount, streamText, tool } from "ai"
import { MockLanguageModelV4, convertArrayToReadableStream } from "ai/test"
import { describe, expect, it } from "vitest"
import { z } from "zod"
import { ToolError, toFriendlyError } from "@/libs/ai/server/friendly-error"

// Un error como los de las APIs de los proveedores (código en `statusCode`).
function apiError(statusCode: number, message = "error") {
  return Object.assign(new Error(message), { statusCode })
}

describe("toFriendlyError", () => {
  it("explica una herramienta que no está disponible", () => {
    const error = Object.assign(
      new Error("Model tried to call unavailable tool"),
      {
        name: "AI_NoSuchToolError",
        toolName: "canva__generate_design"
      }
    )
    expect(toFriendlyError(error)).toContain("«canva__generate_design»")
  })

  it("reconoce una clave inválida", () => {
    expect(toFriendlyError(apiError(401))).toMatch(/clave/)
  })

  it("reconoce la falta de saldo", () => {
    expect(toFriendlyError(apiError(402))).toMatch(/saldo/)
  })

  it("reconoce el límite de uso", () => {
    expect(toFriendlyError(apiError(429))).toMatch(/límite/)
  })

  it("reconoce un servidor local apagado", () => {
    expect(toFriendlyError(new Error("fetch failed"))).toMatch(/servidor local/)
  })

  it("muestra el motivo del proveedor si no lo reconoce", () => {
    expect(toFriendlyError("algo   raro\nsin sentido")).toBe(
      "El modelo no pudo responder: algo raro sin sentido"
    )
  })

  it("reconoce un proveedor sin capacidad", () => {
    expect(
      toFriendlyError(
        new Error(
          "Upstream error from Nvidia: ResourceExhausted: Worker local total request limit reached (16/16)"
        )
      )
    ).toMatch(/saturado/)
  })

  it("explica el límite diario de modelos gratis de OpenRouter", () => {
    const error = Object.assign(apiError(429), {
      responseBody:
        '{"error":{"message":"Rate limit exceeded: free-models-per-day. Add 10 credits to unlock 1000 free model requests per day"}}'
    })
    expect(toFriendlyError(error)).toMatch(/límite diario/)
  })

  it("explica el límite por minuto y el proveedor saturado", () => {
    expect(
      toFriendlyError(
        apiError(429, "Rate limit exceeded: free-models-per-min.")
      )
    ).toMatch(/un minuto/)
    expect(
      toFriendlyError(
        apiError(
          429,
          "google/gemma-3-27b-it:free is temporarily rate-limited upstream"
        )
      )
    ).toMatch(/saturado/)
  })
})

describe("errores de herramientas", () => {
  it("muestran su mensaje tal cual, sin culpar al modelo", () => {
    expect(toFriendlyError(new ToolError("Canva tardó más de 30 s."))).toBe(
      "Canva tardó más de 30 s."
    )
    const wrapped = Object.assign(new Error("envoltorio"), {
      cause: new ToolError("Canva tardó más de 30 s.")
    })
    expect(toFriendlyError(wrapped)).toBe("Canva tardó más de 30 s.")
  })

  it("llegan así al chat cuando la herramienta falla en streamText", async () => {
    const usage = {
      inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
      outputTokens: { total: 1, text: 1, reasoning: 0 }
    }
    const finish = (reason: string) => ({
      type: "finish",
      finishReason: { unified: reason, raw: reason },
      usage
    })
    const steps = [
      [
        { type: "stream-start", warnings: [] },
        { type: "tool-call", toolCallId: "c1", toolName: "canva", input: "{}" },
        finish("tool-calls")
      ],
      [{ type: "stream-start", warnings: [] }, finish("stop")]
    ]
    let call = 0
    const result = streamText({
      model: new MockLanguageModelV4({
        doStream: async () =>
          ({ stream: convertArrayToReadableStream(steps[call++]) }) as never
      }),
      prompt: "hola",
      stopWhen: isStepCount(3),
      tools: {
        canva: tool({
          inputSchema: z.object({}),
          execute: async (): Promise<string> => {
            throw new ToolError("Canva tardó más de 30 s en responder.")
          }
        })
      }
    })

    const chunks: { type: string; errorText?: string }[] = []
    for await (const chunk of result.toUIMessageStream({
      onError: toFriendlyError
    })) {
      chunks.push(chunk as { type: string; errorText?: string })
    }
    expect(
      chunks.find((chunk) => chunk.type === "tool-output-error")?.errorText
    ).toBe("Canva tardó más de 30 s en responder.")
  })
})
