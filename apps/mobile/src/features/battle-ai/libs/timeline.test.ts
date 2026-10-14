// Copiado de may-o/src/features/battle-ai/libs/timeline.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import { advanceTimeline, measurePhases, startTimeline } from "./timeline"

describe("advanceTimeline", () => {
  it("marca razonamiento, texto y final una sola vez", () => {
    let timeline = startTimeline(0)
    timeline = advanceTimeline(timeline, 300, {
      reasoning: true,
      text: false,
      finished: false
    })
    timeline = advanceTimeline(timeline, 400, {
      reasoning: true,
      text: false,
      finished: false
    })
    timeline = advanceTimeline(timeline, 1300, {
      reasoning: true,
      text: true,
      finished: false
    })
    timeline = advanceTimeline(timeline, 3300, {
      reasoning: true,
      text: true,
      finished: true
    })
    expect(timeline).toEqual({
      startedAt: 0,
      reasoningAt: 300,
      textAt: 1300,
      finishedAt: 3300
    })
  })

  it("no cuenta razonamiento que llega después del texto", () => {
    const timeline = advanceTimeline(
      { startedAt: 0, reasoningAt: null, textAt: 500, finishedAt: null },
      900,
      { reasoning: true, text: true, finished: false }
    )
    expect(timeline.reasoningAt).toBeNull()
  })
})

describe("measurePhases", () => {
  it("mide cada fase de una respuesta terminada", () => {
    expect(
      measurePhases(
        { startedAt: 0, reasoningAt: 300, textAt: 1300, finishedAt: 3300 },
        9999
      )
    ).toEqual({
      phase: "finished",
      waitingMs: 300,
      reasoningMs: 1000,
      respondingMs: 2000,
      totalMs: 3300,
      firstTokenMs: 300
    })
  })

  it("mide en vivo mientras razona", () => {
    const phases = measurePhases(
      { startedAt: 0, reasoningAt: 200, textAt: null, finishedAt: null },
      1200
    )
    expect(phases.phase).toBe("reasoning")
    expect(phases.reasoningMs).toBe(1000)
    expect(phases.totalMs).toBe(1200)
  })

  it("sin razonamiento, todo lo que sigue al primer token es respuesta", () => {
    const phases = measurePhases(
      { startedAt: 0, reasoningAt: null, textAt: 400, finishedAt: 1400 },
      0
    )
    expect(phases).toMatchObject({
      waitingMs: 400,
      reasoningMs: 0,
      respondingMs: 1000,
      firstTokenMs: 400
    })
  })
})
