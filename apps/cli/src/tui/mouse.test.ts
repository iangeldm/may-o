import { describe, expect, it } from "vitest"
import { splitMouse } from "./mouse"

describe("splitMouse", () => {
  it("saca la rueda y deja lo que escribió la persona", () => {
    expect(splitMouse("hola\x1b[<64;10;5M\x1b[<65;10;5M")).toEqual({
      text: "hola",
      wheel: ["up", "down"],
      rest: ""
    })
  })

  it("la rueda con shift o ctrl también cuenta", () => {
    expect(splitMouse("\x1b[<68;1;1M\x1b[<81;1;1M").wheel).toEqual([
      "up",
      "down"
    ])
  })

  it("descarta clics y soltar sin tocar el texto", () => {
    expect(splitMouse("a\x1b[<0;3;4Mb\x1b[<0;3;4mc")).toEqual({
      text: "abc",
      wheel: [],
      rest: ""
    })
  })

  it("no toca las flechas ni Esc", () => {
    expect(splitMouse("\x1b[A\x1b").text).toBe("\x1b[A\x1b")
  })

  it("guarda un reporte cortado para el siguiente bloque", () => {
    const first = splitMouse("x\x1b[<64;1")
    expect(first).toEqual({ text: "x", wheel: [], rest: "\x1b[<64;1" })
    expect(splitMouse(`${first.rest};1M`).wheel).toEqual(["up"])
  })
})
