import { describe, expect, it } from "vitest"
import type { ChatMessage } from "@/features/chat/types"
import { toRemoteTurn } from "./remote-message"

const submit = { trigger: "submit-message" }

function message(role: "user" | "assistant", parts: unknown[]): ChatMessage {
  return { id: "m1", role, parts } as ChatMessage
}

describe("toRemoteTurn", () => {
  it("una pregunta va como { text }", () => {
    expect(
      toRemoteTurn(message("user", [{ type: "text", text: "hola" }]), submit)
    ).toEqual({ body: { text: "hola" } })
  })

  it("no regenera, no edita y no manda archivos", () => {
    const user = message("user", [{ type: "text", text: "hola" }])
    expect(
      toRemoteTurn(user, { trigger: "regenerate-message" })
    ).toHaveProperty("error")
    expect(toRemoteTurn(user, { ...submit, edit: true })).toHaveProperty(
      "error"
    )
    expect(
      toRemoteTurn(
        message("user", [
          { type: "text", text: "mira" },
          { type: "file", url: "data:,", mediaType: "text/plain" }
        ]),
        submit
      )
    ).toHaveProperty("error")
  })

  it("la respuesta pausada lleva los permisos y respuestas de su último paso", () => {
    const answer = message("assistant", [
      { type: "step-start" },
      {
        type: "tool-clarify",
        toolCallId: "viejo",
        state: "output-available",
        input: {},
        output: { answers: { a: "1" } }
      },
      { type: "step-start" },
      {
        type: "tool-sh_run",
        toolCallId: "t1",
        state: "approval-responded",
        input: { command: "ls" },
        approval: { id: "ap1", approved: false, reason: "No" }
      },
      {
        type: "tool-plan_exit",
        toolCallId: "t2",
        state: "output-available",
        input: {},
        output: { choice: "revise", feedback: "más corto" }
      }
    ])
    expect(toRemoteTurn(answer, submit)).toEqual({
      body: {
        approvals: [{ approvalId: "ap1", approved: false, reason: "No" }],
        answers: [
          {
            toolCallId: "t2",
            output: { choice: "changes", feedback: "más corto" }
          }
        ]
      }
    })
  })

  it("sin nada respondido es un error", () => {
    expect(
      toRemoteTurn(
        message("assistant", [{ type: "text", text: "listo" }]),
        submit
      )
    ).toHaveProperty("error")
  })
})
