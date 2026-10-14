import type { Input, WebContents } from "electron"

/*
 * Ctrl + / Ctrl - / Ctrl 0 en todas las ventanas (la principal, el invocador
 * y el navegador de Mayo). El menú de Electron trae `CmdOrCtrl+Plus`, que es
 * Shift+= del teclado de EE. UU.: con un teclado en español la tecla «+» no
 * coincide y no se podía volver a agrandar lo que se achicó con Ctrl -.
 */

// Los mismos pasos que Chrome.
const STEPS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3]

export function handleZoomKeys(contents: WebContents) {
  contents.on("before-input-event", (event, input) => {
    const action = zoomAction(input)
    if (!action) return
    // También evita el atajo del menú: si no, Ctrl - achicaría dos veces.
    event.preventDefault()
    if (action === "reset") return contents.setZoomFactor(1)
    contents.setZoomFactor(nextStep(contents.getZoomFactor(), action))
  })
}

function zoomAction(input: Input): "in" | "out" | "reset" | null {
  if (input.type !== "keyDown") return null
  const mod = process.platform === "darwin" ? input.meta : input.control
  // AltGr llega como Ctrl+Alt en Windows: esas combinaciones escriben caracteres.
  if (!mod || input.alt) return null
  if (
    input.key === "+" ||
    input.key === "=" ||
    input.code === "NumpadAdd" ||
    // La «+» del teclado español está donde la «]» del de EE. UU.; con Ctrl
    // Windows a veces no dice qué carácter es.
    (input.code === "BracketRight" && input.key !== "]" && input.key !== "}")
  )
    return "in"
  if (input.key === "-" || input.code === "NumpadSubtract") return "out"
  if (input.key === "0" || input.code === "Numpad0") return "reset"
  return null
}

function nextStep(current: number, direction: "in" | "out") {
  if (direction === "in") {
    return STEPS.find((step) => step > current + 0.001) ?? STEPS.at(-1)!
  }
  return STEPS.findLast((step) => step < current - 0.001) ?? STEPS[0]
}
