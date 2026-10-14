import { isStepCount, streamText } from "ai"
import { MockLanguageModelV4, convertArrayToReadableStream } from "ai/test"
import { describe, expect, it } from "vitest"
import { artifactTool, repairArtifactCall } from "./artifact-tool"

const USAGE = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 }
}

// Un paso del modelo: una llamada a `artifact` con estos argumentos, o texto.
function step(part: { toolInput: string } | { text: string }) {
  const body =
    "toolInput" in part
      ? [
          {
            type: "tool-call",
            toolCallId: `call-${part.toolInput.length}`,
            toolName: "artifact",
            input: part.toolInput
          }
        ]
      : [
          { type: "text-start", id: "t" },
          { type: "text-delta", id: "t", delta: part.text },
          { type: "text-end", id: "t" }
        ]
  const reason = "toolInput" in part ? "tool-calls" : "stop"
  return {
    stream: convertArrayToReadableStream([
      { type: "stream-start", warnings: [] },
      ...body,
      {
        type: "finish",
        finishReason: { unified: reason, raw: reason },
        usage: USAGE
      }
    ])
  }
}

describe("artifactTool", () => {
  it("una llamada vacía o cortada no rompe la respuesta: le pide el archivo de nuevo", async () => {
    const steps = [
      step({ toolInput: "{}" }),
      step({ toolInput: '{"type":"html","content":"<html' }),
      step({ text: "Listo." })
    ]
    let call = 0
    const model = new MockLanguageModelV4({
      doStream: async () => steps[call++] as never
    })

    const errors: unknown[] = []
    const result = streamText({
      model,
      prompt: "Hazme una landing",
      tools: artifactTool(),
      stopWhen: isStepCount(5),
      experimental_repairToolCall: repairArtifactCall,
      onError: ({ error }) => {
        errors.push(error)
      }
    })

    expect(await result.text).toBe("Listo.")
    expect(errors).toEqual([])
    const outputs = (await result.steps).flatMap((item) =>
      item.toolResults.map((toolResult) => toolResult.output)
    )
    expect(outputs).toHaveLength(2)
    expect(
      outputs.every((output) => String(output).startsWith("No llegó"))
    ).toBe(true)
  })

  it("con el archivo, confirma que ya se ve", async () => {
    const execute = artifactTool().artifact.execute!
    const output = await execute(
      { type: "html", title: "A", content: "<h1>A</h1>" },
      { toolCallId: "1", messages: [], context: {} }
    )
    expect(output).toBe("Listo: la persona ya lo ve en el panel.")
  })
})
