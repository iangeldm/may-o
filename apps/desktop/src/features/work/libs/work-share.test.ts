import { describe, expect, it } from "vitest"
import type { ChatMessage } from "@/features/chat"
import { shareCopy } from "./work-share"

const message = (
  role: ChatMessage["role"],
  parts: unknown[],
  metadata?: ChatMessage["metadata"]
) =>
  ({
    id: `${role}-${parts.length}`,
    role,
    parts,
    metadata
  }) as ChatMessage

describe("shareCopy", () => {
  it("deja el texto y cuenta los pasos sin lo que devolvieron", () => {
    const copy = shareCopy([
      message("user", [
        { type: "text", text: "Arregla el login" },
        {
          type: "file",
          mediaType: "image/png",
          url: "data:image/png;base64,AA"
        }
      ]),
      message(
        "assistant",
        [
          { type: "step-start" },
          { type: "reasoning", text: "Reviso el formulario." },
          {
            type: "tool-fs_read",
            toolCallId: "c1",
            state: "output-available",
            input: { path: "C:/repo/.env" },
            output: "DATABASE_URL=postgres://secreto"
          },
          {
            type: "tool-fs_edit",
            toolCallId: "c2",
            state: "output-error",
            input: { path: "C:/repo/src/login.tsx", old: "a", new: "b" },
            errorText: "ENOENT C:/repo/src/login.tsx"
          },
          { type: "data-todo", data: { items: [] } },
          { type: "text", text: "Listo." }
        ],
        { model: "openai:gpt-5", createdAt: "2026-10-14T10:00:00Z" }
      )
    ])

    expect(copy).toEqual([
      {
        id: "user-2",
        role: "user",
        parts: [{ type: "text", text: "Arregla el login" }],
        metadata: {}
      },
      {
        id: "assistant-6",
        role: "assistant",
        parts: [
          { type: "step-start" },
          { type: "reasoning", text: "Reviso el formulario." },
          {
            type: "tool-shared_step",
            toolCallId: "c1",
            state: "output-available",
            input: { label: "Leyó .env" }
          },
          {
            type: "tool-shared_step",
            toolCallId: "c2",
            state: "output-error",
            input: { label: "Editó login.tsx" },
            errorText: "Este paso falló."
          },
          { type: "text", text: "Listo." }
        ],
        metadata: { model: "openai:gpt-5", createdAt: "2026-10-14T10:00:00Z" }
      }
    ])
  })

  it("tapa las claves del texto y de los comandos", () => {
    const [answer] = shareCopy([
      message("assistant", [
        {
          type: "text",
          text: "Usé la clave sk-proj-abcdefghijklmnopqrstuvwxyz123456."
        },
        {
          type: "tool-sh_run",
          toolCallId: "c1",
          state: "output-available",
          input: { command: "curl -H token=abcdefghijklmnop https://x.co" },
          output: { stdout: "ok" }
        }
      ])
    ])

    const text = JSON.stringify(answer)
    expect(text).not.toContain("abcdefghijklmnopqrstuvwxyz123456")
    expect(text).not.toContain("token=abcdefghijklmnop")
  })

  it("guarda los artefactos y omite pasos a medias o internos", () => {
    const [answer] = shareCopy([
      message("assistant", [
        {
          type: "tool-artifact",
          toolCallId: "a1",
          state: "output-available",
          input: { type: "html", title: "Juego", content: "<canvas>" },
          output: { ok: true }
        },
        {
          type: "tool-sh_run",
          toolCallId: "c1",
          state: "input-available",
          input: { command: "rm -rf dist" }
        },
        {
          type: "tool-tool_search",
          toolCallId: "c2",
          state: "output-available",
          input: {},
          output: []
        }
      ])
    ])

    expect(answer?.parts).toEqual([
      {
        type: "tool-artifact",
        toolCallId: "a1",
        state: "output-available",
        input: { type: "html", title: "Juego", content: "<canvas>" }
      }
    ])
  })

  it("salta los mensajes que quedan vacíos", () => {
    const copy = shareCopy([
      message("user", [
        { type: "file", mediaType: "text/plain", url: "data:,x" }
      ]),
      message("assistant", [{ type: "step-start" }])
    ])
    expect(copy).toEqual([])
  })
})
