import { describe, expect, it } from "vitest"
import {
  ROUTINE_TEMPLATES,
  type Routine,
  matchRoutine,
  routineSchema
} from "./routines"

const routines: Routine[] = ROUTINE_TEMPLATES.map((routine, index) => ({
  ...routine,
  id: String(index)
}))

describe("matchRoutine", () => {
  it("reconoce la frase exacta y dicha con otras palabras alrededor", () => {
    expect(matchRoutine("Modo trabajo.", routines)?.name).toBe("Modo trabajo")
    expect(
      matchRoutine("Activa el modo trabajo por favor", routines)?.name
    ).toBe("Modo trabajo")
    expect(matchRoutine("¡Buenos días!", routines)?.name).toBe("Buenos días")
  })

  it("no confunde otra pregunta con una rutina", () => {
    expect(matchRoutine("¿Qué hora es?", routines)).toBeNull()
    expect(matchRoutine("trabajo", routines)).toBeNull()
  })

  it("ignora las rutinas apagadas", () => {
    const off = routines.map((routine) => ({ ...routine, enabled: false }))
    expect(matchRoutine("modo trabajo", off)).toBeNull()
  })
})

describe("routineSchema", () => {
  it("acepta las plantillas", () => {
    for (const routine of ROUTINE_TEMPLATES) {
      expect(routineSchema.safeParse(routine).success).toBe(true)
    }
  })

  it("rechaza una acción que no existe", () => {
    const bad = {
      name: "x",
      phrases: ["xx"],
      steps: [{ kind: "action", tool: "rm_rf", input: {} }]
    }
    expect(routineSchema.safeParse(bad).success).toBe(false)
  })
})
