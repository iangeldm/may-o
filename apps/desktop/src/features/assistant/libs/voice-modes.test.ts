import { describe, expect, it } from "vitest"
import { parseLocalCommand } from "./commands"
import {
  dictationText,
  dueRoutines,
  isDictationEnd,
  routineTriggersSchema
} from "./voice-modes"

describe("dictado", () => {
  it("empieza y termina con frases sueltas", () => {
    expect(parseLocalCommand("Modo dictado.")).toBe("dictate")
    expect(parseLocalCommand("Empieza a dictar")).toBe("dictate")
    expect(isDictationEnd("Fin del dictado.")).toBe(true)
    expect(isDictationEnd("Mayo, para de dictar")).toBe(true)
    expect(isDictationEnd("El fin del mundo")).toBe(false)
  })

  it("une las frases con espacio y respeta los saltos de línea dichos", () => {
    expect(dictationText("Hola, Ana.", "")).toBe("Hola, Ana.")
    expect(dictationText("¿Cómo estás?", "Hola, Ana.")).toBe(" ¿Cómo estás?")
    expect(
      dictationText("Te escribo por lo de mañana. Nueva línea.", "x")
    ).toBe(" Te escribo por lo de mañana.\n")
    expect(dictationText("Saludos, Pedro.", "mañana.\n")).toBe(
      "Saludos, Pedro."
    )
    expect(dictationText("Dijo abre comillas listo cierra comillas.", "")).toBe(
      "Dijo «listo»."
    )
    expect(dictationText("   ", "algo")).toBe("")
  })
})

describe("«¿qué estaba haciendo?»", () => {
  it("se reconoce dicho de varias formas", () => {
    for (const text of [
      "¿Qué estaba haciendo?",
      "En qué estábamos trabajando",
      "¿Dónde quedamos?",
      "¿Qué hice hoy?"
    ]) {
      expect(parseLocalCommand(text), text).toBe("recap")
    }
    expect(parseLocalCommand("¿Qué estaba pensando Ana?")).toBeNull()
  })
})

describe("rutinas por contexto", () => {
  const triggers = routineTriggersSchema.parse({
    manana: {
      event: "unlock",
      from: "07:00",
      to: "10:00",
      days: [1, 2, 3, 4, 5]
    },
    noche: { event: "unlock", from: "22:00", to: "02:00" }
  })
  // Miércoles 15 de octubre de 2026, hora local.
  const at = (hour: number, minute = 0, day = 15) =>
    new Date(2026, 9, day, hour, minute)

  it("corre en su franja y sus días, una vez al día", () => {
    expect(dueRoutines(triggers, {}, at(8, 30))).toEqual(["manana"])
    expect(dueRoutines(triggers, { manana: "2026-10-15" }, at(8, 30))).toEqual(
      []
    )
    expect(dueRoutines(triggers, {}, at(11))).toEqual([])
    // Sábado 18: la de la mañana no (solo entre semana).
    expect(dueRoutines(triggers, {}, at(8, 0, 18))).toEqual([])
  })

  it("una franja que cruza la medianoche", () => {
    expect(dueRoutines(triggers, {}, at(23, 15))).toEqual(["noche"])
    expect(dueRoutines(triggers, {}, at(1, 0))).toEqual(["noche"])
    expect(dueRoutines(triggers, {}, at(3, 0))).toEqual([])
  })

  it("valida las horas", () => {
    expect(
      routineTriggersSchema.safeParse({
        x: { event: "unlock", from: "7", to: "10:00" }
      }).success
    ).toBe(false)
  })
})
