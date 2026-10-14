import type { UIMessage } from "ai"
import { describe, expect, it } from "vitest"
import { withoutPendingTools } from "./messages"

const tool = (state: string, id: string) =>
  ({
    type: "tool-pc_open_app",
    toolCallId: id,
    state,
    input: {},
    ...(state === "output-available" && { output: {} })
  }) as unknown as UIMessage["parts"][number]

describe("withoutPendingTools", () => {
  it("quita las llamadas sin resultado y deja las terminadas", () => {
    const messages: UIMessage[] = [
      { id: "1", role: "user", parts: [{ type: "text", text: "abre" }] },
      {
        id: "2",
        role: "assistant",
        parts: [
          tool("input-available", "a"),
          tool("approval-responded", "b"),
          tool("output-available", "c")
        ]
      },
      { id: "3", role: "user", parts: [{ type: "text", text: "otra" }] }
    ]
    const [, answer] = withoutPendingTools(messages)
    expect(
      answer.parts.map((part) => (part as { toolCallId: string }).toolCallId)
    ).toEqual(["c"])
  })

  it("en el último mensaje deja el permiso recién respondido", () => {
    const messages: UIMessage[] = [
      { id: "1", role: "user", parts: [{ type: "text", text: "borra" }] },
      { id: "2", role: "assistant", parts: [tool("approval-responded", "a")] }
    ]
    expect(withoutPendingTools(messages)[1].parts).toHaveLength(1)
  })
})
