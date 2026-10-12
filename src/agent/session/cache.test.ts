import type { ModelMessage } from "ai"
import { describe, expect, it } from "vitest"
import { cachedInstructions, usesPromptCache, withCacheMarks } from "./cache"

const isReminder = (message: ModelMessage) =>
  Boolean(
    (message.providerOptions?.mayo as { reminder?: boolean } | undefined)
      ?.reminder
  )
const marked = (messages: ModelMessage[]) =>
  messages.map((message) =>
    Boolean(
      (message.providerOptions?.anthropic as { cacheControl?: unknown })
        ?.cacheControl
    )
  )

describe("caché del prompt", () => {
  it("solo Claude necesita marcas", () => {
    expect(usesPromptCache("anthropic:claude-opus-5-5")).toBe(true)
    expect(usesPromptCache("openrouter:anthropic/claude-sonnet-5-5")).toBe(true)
    expect(usesPromptCache("openai:gpt-5")).toBe(false)
    expect(usesPromptCache("openrouter:google/gemini-3-pro")).toBe(false)
    expect(typeof cachedInstructions("x", "openai:gpt-5")).toBe("string")
    expect(cachedInstructions("x", "anthropic:claude-opus-5-5")).toMatchObject({
      role: "system",
      providerOptions: { anthropic: { cacheControl: { type: "ephemeral" } } }
    })
  })

  it("la marca avanza: los dos últimos mensajes, sin contar recordatorios", () => {
    const reminder: ModelMessage = {
      role: "user",
      content: "<recordatorio>x</recordatorio>",
      providerOptions: { mayo: { reminder: true } }
    }
    const step1: ModelMessage[] = [
      { role: "user", content: "a" },
      { role: "assistant", content: "b" },
      { role: "user", content: "c" },
      reminder
    ]
    const first = withCacheMarks(step1, isReminder)
    expect(marked(first)).toEqual([false, true, true, false])

    // Paso siguiente: llegan dos mensajes nuevos; las marcas viejas se quitan.
    const step2 = withCacheMarks(
      [
        ...first.filter((message) => !isReminder(message)),
        { role: "assistant", content: "d" },
        { role: "user", content: "e" }
      ],
      isReminder
    )
    expect(marked(step2)).toEqual([false, false, false, true, true])
    // Lo que no era nuestro se queda (el recordatorio sigue reconocible).
    expect(isReminder(withCacheMarks([reminder], isReminder)[0])).toBe(true)
  })
})
