import { describe, expect, it } from "vitest"
import { WorkShareBody } from "@/validators/work-shares.schema"

describe("WorkShareBody", () => {
  it("deja solo lo que se muestra de cada parte", () => {
    const parsed = WorkShareBody.parse({
      title: "  Arreglar el login ",
      messages: [
        {
          id: "m1",
          role: "assistant",
          parts: [
            { type: "text", text: "Listo.", providerMetadata: { x: 1 } },
            {
              type: "tool-shared_step",
              toolCallId: "c1",
              state: "output-available",
              input: { label: "Editó page.tsx", command: "cat .env" },
              output: "TOKEN=123"
            }
          ],
          metadata: { model: "openai:gpt-5", usage: { cost: 1 } }
        }
      ]
    })

    expect(parsed.title).toBe("Arreglar el login")
    expect(parsed.messages[0]).toEqual({
      id: "m1",
      role: "assistant",
      parts: [
        { type: "text", text: "Listo." },
        {
          type: "tool-shared_step",
          toolCallId: "c1",
          state: "output-available",
          input: { label: "Editó page.tsx" }
        }
      ],
      metadata: { model: "openai:gpt-5" }
    })
  })

  it("rechaza herramientas que no son un paso o un artefacto", () => {
    const result = WorkShareBody.safeParse({
      title: "x",
      messages: [
        {
          id: "m1",
          role: "assistant",
          parts: [
            {
              type: "tool-fs_read",
              toolCallId: "c1",
              state: "output-available",
              input: { path: ".env" },
              output: "TOKEN=123"
            }
          ]
        }
      ]
    })
    expect(result.success).toBe(false)
  })

  it("rechaza una conversación vacía", () => {
    expect(WorkShareBody.safeParse({ title: "x", messages: [] }).success).toBe(
      false
    )
  })
})
