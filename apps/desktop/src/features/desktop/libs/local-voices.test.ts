import { describe, expect, it } from "vitest"
import {
  LOCAL_VOICES,
  findLocalVoice,
  isLocalVoiceId,
  localVoiceId
} from "./local-voices"

describe("voces locales (Piper)", () => {
  it("cada voz tiene un id único que coincide con su archivo", () => {
    const ids = LOCAL_VOICES.map((voice) => voice.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const voice of LOCAL_VOICES) {
      expect(voice.path.endsWith(`/${voice.id}`)).toBe(true)
      expect(voice.md5).toMatch(/^[0-9a-f]{32}$/)
    }
  })

  it("encuentra la voz con o sin el prefijo local:", () => {
    const [first] = LOCAL_VOICES
    expect(findLocalVoice(localVoiceId(first))).toBe(first)
    expect(findLocalVoice(first.id)).toBe(first)
    expect(findLocalVoice("local:../../etc/passwd")).toBeUndefined()
  })

  it("distingue los ids locales de los del navegador y la nube", () => {
    expect(isLocalVoiceId("local:es_MX-claude-high")).toBe(true)
    expect(isLocalVoiceId("browser:local:x")).toBe(false)
    expect(isLocalVoiceId("openai:nova")).toBe(false)
  })
})
