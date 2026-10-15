import { describe, expect, it } from "vitest"
import { SITE } from "@/config/site"
import { matchWakePhrase, stripWakeWord, wakeThreshold } from "./wake-phrase"

/*
 * Los textos son los que escribió whisper (base, español) al oír frases con
 * las voces de Windows: así suena «Hey Mayo» de verdad para el modelo.
 */

describe("matchWakePhrase", () => {
  it("despierta con el nombre al principio, como lo escribe whisper", () => {
    for (const heard of [
      "Mayo",
      "Mayo.",
      "Hei mayo",
      "¡Hey Mayo!",
      "Oye, mayo, que hora es.",
      "E y mayo.",
      "e imayo sube el volumen.",
      "J-Mayo sube el volumen.",
      "J y Mayo sube el volumen.",
      "EY Maio",
      "Hei Mayu.",
      "¡Eh, Mayo!",
      "A y mayor.",
      "¡Jey Mayo!"
    ]) {
      expect(matchWakePhrase(heard), heard).not.toBeNull()
    }
  })

  it("también con «May-O» en inglés (lo que escribió whisper al oírlo)", () => {
    expect(matchWakePhrase("Hey Mayo.")?.rest).toBe("")
    expect(matchWakePhrase("Hi Mayo! What time is it?")?.rest).toBe(
      "What time is it?"
    )
    expect(matchWakePhrase("OK, Mayo. Turn up the volume.")?.rest).toBe(
      "Turn up the volume."
    )
    expect(matchWakePhrase("Hey May-O, open Spotify")?.rest).toBe(
      "open Spotify"
    )
    expect(matchWakePhrase("male.", 0.5)).toBeNull()
    expect(matchWakePhrase("male.", 0.8)).toEqual({ rest: "" })
  })

  it("devuelve lo que pidió en la misma frase", () => {
    expect(matchWakePhrase("Mayo, abre Spotify.")?.rest).toBe("abre Spotify.")
    expect(matchWakePhrase("Oye, mayo, ¿qué hora es?")?.rest).toBe(
      "¿qué hora es?"
    )
    expect(matchWakePhrase("Hey Mayo")?.rest).toBe("")
  })

  it("no despierta con «mayo» en medio de otra frase", () => {
    for (const heard of [
      "El 5 de mayo es feriado.",
      "Voy a comprar mayonesa.",
      "Me llamo Mario.",
      "Mañana tengo una reunión.",
      "Hola, cómo estás?",
      "El mayor problema es el tiempo"
    ]) {
      expect(matchWakePhrase(heard), heard).toBeNull()
    }
  })

  it("la sensibilidad decide cuánto acepta", () => {
    expect(matchWakePhrase("Mayor", 0.2)).toBeNull()
    expect(matchWakePhrase("Mayor", 0.5)).toEqual({ rest: "" })
    expect(matchWakePhrase("Mallo, pon música", 0.2)).toBeNull()
    expect(matchWakePhrase("Mallo, pon música", 0.5)?.rest).toBe("pon música")
  })
})

describe("stripWakeWord", () => {
  it("quita el nombre del pedido y deja lo demás igual", () => {
    expect(stripWakeWord("Hey Mayo, ¿qué hora es?")).toBe("¿qué hora es?")
    expect(stripWakeWord("Mayo. Sube el volumen.")).toBe("Sube el volumen.")
    expect(stripWakeWord("¿Cuánta batería tengo?")).toBe(
      "¿Cuánta batería tengo?"
    )
  })
})

describe("wakeThreshold", () => {
  const base = SITE.assistant.wakeModelThreshold

  it("al 50 % usa el umbral calibrado", () => {
    expect(wakeThreshold(0.5)).toBeCloseTo(base)
  })

  it("más sensible pide menos puntaje, y nunca pasa de 0,95", () => {
    expect(wakeThreshold(1)).toBeCloseTo(base / 2)
    expect(wakeThreshold(0)).toBeCloseTo(Math.min(0.95, base * 2))
    expect(wakeThreshold(0.8)).toBeLessThan(wakeThreshold(0.2))
  })
})
