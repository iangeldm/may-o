import { describe, expect, it } from "vitest"
import {
  EMPTY,
  at,
  backspace,
  deleteWordBack,
  insert,
  killToEnd,
  killToStart,
  layout,
  lineEnd,
  lineStart,
  verticalMove,
  wordLeft,
  wordRight
} from "./buffer"

describe("el texto del composer", () => {
  it("escribe y borra donde está el cursor", () => {
    let buffer = insert(EMPTY, "hola")
    buffer = insert(at(buffer.text, 2), "-")
    expect(buffer).toEqual({ text: "ho-la", cursor: 3 })
    expect(backspace(buffer)).toEqual({ text: "hola", cursor: 2 })
    expect(backspace(at("x", 0))).toEqual({ text: "x", cursor: 0 })
  })

  it("salta y borra por palabras (con tildes)", () => {
    const buffer = at("arregla el método  ")
    expect(wordLeft(buffer).cursor).toBe(11)
    expect(wordRight(at(buffer.text, 0)).cursor).toBe(7)
    expect(deleteWordBack(buffer).text).toBe("arregla el ")
  })

  it("inicio, final y borrar dentro de la línea del cursor", () => {
    const buffer = at("uno\ndos tres\ncuatro", 6)
    expect(lineStart(buffer).cursor).toBe(4)
    expect(lineEnd(buffer).cursor).toBe(12)
    expect(killToEnd(buffer).text).toBe("uno\ndo\ncuatro")
    expect(killToStart(buffer).text).toBe("uno\ns tres\ncuatro")
    // Al final de la línea, ctrl+k junta con la siguiente.
    expect(killToEnd(at("a\nb", 1)).text).toBe("ab")
  })

  it("↑/↓ entre líneas guardan la columna; en los bordes dan null", () => {
    const buffer = at("abcdef\nab\nabcd", 5)
    const down = verticalMove(buffer, 1)
    expect(down?.cursor).toBe(9)
    expect(verticalMove(down!, 1)?.cursor).toBe(12)
    expect(verticalMove(buffer, -1)).toBeNull()
    expect(verticalMove(at("abcdef\nab\nabcd"), 1)).toBeNull()
  })

  it("dice en qué línea y columna está el cursor", () => {
    expect(layout(at("uno\ndos", 5))).toEqual({
      lines: ["uno", "dos"],
      row: 1,
      column: 1
    })
    expect(layout(EMPTY)).toEqual({ lines: [""], row: 0, column: 0 })
  })
})
