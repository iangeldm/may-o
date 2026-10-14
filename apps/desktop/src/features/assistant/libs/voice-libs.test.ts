import { describe, expect, it } from "vitest"
import {
  DESKTOP_TOOLS,
  desktopToolLabel,
  isDesktopToolName
} from "./desktop-tools"
import { isRetryable, spokenError } from "./spoken-error"
import { buildVocabulary } from "./stt-vocabulary"
import { createTurnClock } from "./turn-clock"

describe("buildVocabulary", () => {
  it("starts with the wake name, then recent talk, words, folders and apps", () => {
    const prompt = buildVocabulary({
      words: ["Tienda Ñandú"],
      apps: ["Visual Studio Code", "Spotify"],
      recent: "abre   la carpeta\nde fotos"
    })
    expect(prompt.startsWith("Mayo. abre la carpeta de fotos")).toBe(true)
    expect(prompt).toContain("Tienda Ñandú")
    expect(prompt).toContain("Descargas")
    expect(prompt).toContain("Visual Studio Code")
    expect(prompt.endsWith(".")).toBe(true)
  })

  it("drops duplicates (any case), empty names and very long app names", () => {
    const prompt = buildVocabulary({
      words: ["descargas", "  ", "Spotify"],
      apps: ["spotify", "Una aplicación con un nombre larguísimo de verdad"],
      recent: ""
    })
    expect(prompt.match(/spotify/gi)).toHaveLength(1)
    expect(prompt.match(/descargas/gi)).toHaveLength(1)
    expect(prompt).not.toContain("larguísimo")
  })

  it("never passes whisper's budget", () => {
    const words = Array.from({ length: 300 }, (_, index) => `Palabra${index}`)
    expect(
      buildVocabulary({ words, apps: [], recent: "x".repeat(500) }).length
    ).toBeLessThanOrEqual(701)
  })
})

describe("spokenError", () => {
  it("says one short phrase per kind of error", () => {
    expect(spokenError("Sube el límite de gasto")).toMatch(/límite de gasto/)
    expect(spokenError("401 Unauthorized: invalid api key")).toMatch(/clave/)
    expect(spokenError("insufficient credits")).toMatch(/saldo/)
    expect(spokenError("fetch failed ECONNREFUSED")).toMatch(/conectarme/)
    expect(spokenError("model overloaded")).toMatch(/saturado/)
    expect(spokenError("qué es esto")).toMatch(/detalle está en pantalla/)
  })

  it("never reads the provider's text aloud", () => {
    const raw = 'Error 500: {"error":{"message":"secret stack"}}'
    expect(spokenError(raw)).not.toContain("secret")
  })

  it("retries with another model only when another could work", () => {
    expect(isRetryable("El modelo está saturado")).toBe(true)
    expect(isRetryable("429 rate limit")).toBe(true)
    expect(isRetryable("503 Service Unavailable")).toBe(true)
    expect(isRetryable("Falta la clave del proveedor")).toBe(false)
    expect(isRetryable("rate limit: sin saldo")).toBe(false)
  })
})

describe("createTurnClock", () => {
  function fakeNow(times: number[]) {
    let index = 0
    return () => times[Math.min(index++, times.length - 1)]
  }

  it("measures understand, think, voice and reflex", () => {
    const clock = createTurnClock("wake", fakeNow([1000, 1400, 2000, 2300]))
    clock.speechEnded()
    clock.transcribed("abre spotify y pon música")
    clock.firstToken()
    clock.firstToken()
    clock.firstAudio()
    expect(clock.timings()).toEqual({
      understand: 400,
      think: 600,
      voice: 300,
      reflex: 1300
    })
  })

  it("records tools, actions, the routine and how it ended", () => {
    const clock = createTurnClock("hotkey", () => 0)
    clock.tool("pc_open_app")
    clock.tool("pc_open_app")
    clock.action(true)
    clock.action(false)
    clock.routine("buenos-dias")
    clock.sent()
    clock.cancelled()
    clock.finish(42)
    expect(clock.isFinished()).toBe(true)
    expect(clock.record()).toMatchObject({
      source: "hotkey",
      outcome: "cancelled",
      tools: ["pc_open_app"],
      actionsOk: 1,
      actionsFailed: 1,
      routineId: "buenos-dias",
      sent: true,
      answerChars: 42
    })
  })

  it("a briefing starts its clock when asked (nobody spoke)", () => {
    const clock = createTurnClock("briefing", fakeNow([500, 900, 1200]))
    clock.firstToken()
    clock.firstAudio()
    expect(clock.timings()).toMatchObject({ think: 400, reflex: 700 })
  })

  it("keeps only the beginning of a long phrase", () => {
    const clock = createTurnClock("wake", () => 0)
    clock.transcribed("a".repeat(500))
    expect(clock.record().phrase).toHaveLength(120)
  })
})

describe("DESKTOP_TOOLS", () => {
  it("only power and emptying the bin need approval among the risky ones", () => {
    expect(DESKTOP_TOOLS.pc_power.approval).toBe(true)
    expect(DESKTOP_TOOLS.pc_empty_recycle_bin.approval).toBe(true)
    expect(DESKTOP_TOOLS.pc_open_app.approval).toBe(false)
  })

  it("validates the model's input before Electron runs anything", () => {
    expect(
      DESKTOP_TOOLS.pc_open_url.input.safeParse({ url: "notaurl" }).success
    ).toBe(false)
    expect(
      DESKTOP_TOOLS.pc_press_keys.input.safeParse({ keys: "alt+f4; rm" })
        .success
    ).toBe(false)
    expect(
      DESKTOP_TOOLS.pc_press_keys.input.safeParse({ keys: "ctrl+s" }).success
    ).toBe(true)
    expect(
      DESKTOP_TOOLS.pc_power.input.safeParse({ action: "format" }).success
    ).toBe(false)
    expect(
      DESKTOP_TOOLS.pc_brightness.input.safeParse({ level: 140 }).success
    ).toBe(false)
  })

  it("names what it is about to do, for the HUD and the spoken confirmation", () => {
    expect(isDesktopToolName("pc_open_app")).toBe(true)
    expect(isDesktopToolName("toString")).toBe(false)
    expect(desktopToolLabel("pc_open_app", { name: "Spotify" })).toBe(
      "abrir Spotify"
    )
    expect(desktopToolLabel("pc_open_app", null)).toBe("abrir una app")
    expect(desktopToolLabel("otra_cosa", {})).toBe("otra_cosa")
  })
})
