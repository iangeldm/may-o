import { useStdin, useStdout } from "ink"
import { useEffect, useRef } from "react"

/*
 * La rueda del mouse en una pantalla alterna. Sin esto, muchas terminales
 * (Windows Terminal, xterm…) convierten la rueda en flechas ↑↓ y el input las
 * toma por el historial. Con el reporte SGR (?1000 + ?1006) la rueda llega
 * como `ESC [ < 64|65 ; x ; y M`: la sacamos del flujo antes de que Ink la
 * vea y la entregamos aparte. Todo lo demás (teclas, pegado) pasa igual.
 * Con el reporte activo la terminal no deja seleccionar con el mouse: se
 * selecciona con Shift + arrastrar.
 */

export type Wheel = "up" | "down"

const ENABLE = "\x1b[?1000h\x1b[?1006h"
const DISABLE = "\x1b[?1006l\x1b[?1000l"
/* eslint-disable no-control-regex */
// Botón, columna, fila y M (presionar) o m (soltar).
const SEQUENCE = /\x1b\[<(\d+);(\d+);(\d+)([Mm])/g
// Un reporte cortado al final del bloque: se espera el resto.
const PARTIAL = /\x1b\[<[\d;]*$/
/* eslint-enable no-control-regex */

/**
 * Separa lo del mouse de lo que escribió la persona. Devuelve el texto sin los
 * reportes (clics y movimiento se descartan), las ruedas en orden y, si el
 * bloque terminó a medias, ese pedazo para pegarlo al siguiente.
 */
export function splitMouse(chunk: string): {
  text: string
  wheel: Wheel[]
  rest: string
} {
  const wheel: Wheel[] = []
  let text = chunk.replace(SEQUENCE, (_all, button: string, _x, _y, end) => {
    const code = Number(button)
    // 64 arriba, 65 abajo (más los bits de shift/alt/ctrl: 4, 8, 16).
    if (code & 64 && end === "M") wheel.push(code & 1 ? "down" : "up")
    return ""
  })
  const partial = PARTIAL.exec(text)
  if (partial) text = text.slice(0, partial.index)
  return { text, wheel, rest: partial ? partial[0] : "" }
}

const listeners = new Set<(direction: Wheel) => void>()

/** Quien quiera la rueda (la conversación, una lista de un diálogo). */
export function useWheel(onWheel: (direction: Wheel) => void, active = true) {
  const handler = useRef(onWheel)
  handler.current = onWheel
  useEffect(() => {
    if (!active) return
    const listener = (direction: Wheel) => handler.current(direction)
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }, [active])
}

/**
 * Activa el reporte de la rueda y la reparte a quienes usan useWheel. Se monta
 * una sola vez (la app); no hace nada si no es una terminal.
 */
export function useMouseCapture() {
  const { stdin } = useStdin()
  const { stdout } = useStdout()

  useEffect(() => {
    if (!stdin.isTTY || !stdout.isTTY) return
    const original = stdin.read.bind(stdin)
    let carry = ""
    // Ink lee con stdin.read() en un bucle: aquí le quitamos lo del mouse.
    stdin.read = ((size?: number) => {
      const chunk = original(size) as string | Buffer | null
      if (chunk === null) return null
      const input = carry + chunk.toString()
      const { text, wheel, rest } = splitMouse(input)
      carry = rest
      for (const direction of wheel)
        for (const listener of listeners) listener(direction)
      return text
    }) as typeof stdin.read
    stdout.write(ENABLE)
    const off = () => stdout.write(DISABLE)
    process.once("exit", off)
    return () => {
      stdin.read = original as typeof stdin.read
      process.removeListener("exit", off)
      off()
    }
  }, [stdin, stdout])
}
