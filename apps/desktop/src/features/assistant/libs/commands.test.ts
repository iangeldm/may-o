import { describe, expect, it } from "vitest"
import {
  isCancel,
  isDangling,
  isUnclear,
  parseConfirmation,
  parseLocalCommand
} from "./commands"

describe("isCancel", () => {
  it("reconoce cuando ya no quieres nada", () => {
    expect(isCancel("Olvídalo.")).toBe(true)
    expect(isCancel("nada")).toBe(true)
    expect(isCancel("nada de lluvia hoy")).toBe(false)
  })

  it("se calla con «para» y cierra con «gracias»", () => {
    expect(isCancel("¡Para!")).toBe(true)
    expect(isCancel("Cállate.")).toBe(true)
    expect(isCancel("Gracias.")).toBe(true)
    expect(isCancel("para mañana a las 8")).toBe(false)
  })
})

describe("parseConfirmation", () => {
  it("entiende sí y no", () => {
    expect(parseConfirmation("Sí, dale")).toBe(true)
    expect(parseConfirmation("Claro.")).toBe(true)
    expect(parseConfirmation("No, mejor no")).toBe(false)
    expect(parseConfirmation("¿Qué dijiste?")).toBeNull()
  })
})

describe("parseLocalCommand", () => {
  it("olvida la conversación", () => {
    expect(parseLocalCommand("Olvida la conversación.")).toBe("reset")
    expect(parseLocalCommand("Empecemos de nuevo")).toBe("reset")
    expect(parseLocalCommand("borra el contexto")).toBe("reset")
    expect(parseLocalCommand("Borra el historial")).toBe("reset")
  })

  it("repite y cambia la velocidad", () => {
    expect(parseLocalCommand("¿Qué dijiste?")).toBe("repeat")
    expect(parseLocalCommand("Repítelo, por favor")).toBe("repeat")
    expect(parseLocalCommand("Más despacio")).toBe("slower")
    expect(parseLocalCommand("habla más rápido")).toBe("faster")
  })

  it("no confunde un pedido real", () => {
    expect(parseLocalCommand("borra la carpeta fotos")).toBeNull()
    expect(parseLocalCommand("repite la canción")).toBeNull()
  })
})

describe("isUnclear", () => {
  it("solo muletillas no es un pedido", () => {
    expect(isUnclear("")).toBe(true)
    expect(isUnclear("Eh... mmm, bueno")).toBe(true)
    expect(isUnclear("abre Spotify")).toBe(false)
    expect(isUnclear("Spotify")).toBe(false)
  })
})

describe("isDangling", () => {
  it("frases a medias", () => {
    expect(isDangling("abre la carpeta de")).toBe(true)
    expect(isDangling("crea un archivo y")).toBe(true)
    // whisper suele cerrar con punto aunque sigas hablando
    expect(isDangling("Abre la carpeta de.")).toBe(true)
    expect(isDangling("abre la carpeta de fotos")).toBe(false)
    expect(isDangling("¿Qué es la?")).toBe(false)
  })
})
