// Copiado de may-o/src/features/voice/libs/speech.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import { callStatus } from "./call-status"
import { isUserTalking } from "./recognition"
import { toSpeechText } from "./speech-text"

describe("toSpeechText", () => {
  it("quita los símbolos de Markdown y los enlaces", () => {
    expect(toSpeechText("## Hola\n**mundo** [aquí](https://x.com)")).toBe(
      "Hola. mundo aquí"
    )
  })

  it("no lee los bloques de código", () => {
    expect(toSpeechText("Mira:\n```js\nconst a = 1\n```")).toContain(
      "código en pantalla"
    )
  })
})

describe("isUserTalking", () => {
  const answer = "Hoy va a llover en Barranquilla por la tarde"

  it("reconoce el eco de la IA", () => {
    expect(isUserTalking("va a llover en Barranquilla", answer)).toBe(false)
  })

  it("reconoce a la persona cuando dice otras palabras", () => {
    expect(isUserTalking("mejor cuéntame un chiste", answer)).toBe(true)
  })

  it("una sola palabra solo cuenta si es para detenerla", () => {
    expect(isUserTalking("espera", answer)).toBe(true)
    expect(isUserTalking("tarde", answer)).toBe(false)
  })
})

describe("callStatus", () => {
  const base = {
    supported: true,
    micError: "",
    heard: "",
    busy: false,
    speaking: false,
    muted: false,
    ready: true
  }

  it("escucha cuando está lista", () => {
    expect(callStatus(base)).toMatchObject({ orb: "listening", tone: "muted" })
  })

  it("muestra el error del micrófono en rojo", () => {
    expect(callStatus({ ...base, micError: "Sin permiso" })).toMatchObject({
      orb: "asleep",
      caption: "Sin permiso",
      tone: "error"
    })
  })

  it("lo que oyó va antes que el estado de la IA", () => {
    expect(
      callStatus({ ...base, heard: "hola", speaking: true })
    ).toMatchObject({ orb: "listening", caption: "hola", tone: "heard" })
  })

  it("avisa si el navegador no reconoce la voz", () => {
    expect(callStatus({ ...base, supported: false }).orb).toBe("asleep")
  })
})
