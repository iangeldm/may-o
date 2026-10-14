import type { UIMessage } from "ai"
import { describe, expect, it } from "vitest"
import { toSpeechText } from "@/features/voice"
import { spokenText } from "./spoken-answer"
import { spokenError } from "./spoken-error"

function message(...parts: (string | { tool: string })[]): UIMessage {
  return {
    id: "a",
    role: "assistant",
    parts: parts.map((part) =>
      typeof part === "string"
        ? { type: "text" as const, text: part }
        : {
            type: `tool-${part.tool}` as const,
            toolCallId: part.tool,
            state: "output-available" as const,
            input: {},
            output: {}
          }
    )
  } as UIMessage
}

describe("toSpeechText: lo técnico no se lee", () => {
  it("dice las rutas por su nombre", () => {
    expect(
      toSpeechText("Lo guardé en C:\\Users\\Ana\\Documents\\informe.pdf.")
    ).toBe("Lo guardé en informe.pdf.")
    expect(toSpeechText("Está en ~/Descargas/fotos")).toBe("Está en fotos")
  })

  it("no lee comandos ni opciones", () => {
    expect(toSpeechText("Ejecuté `npm install --save zod` y funcionó.")).toBe(
      "Ejecuté y funcionó."
    )
    expect(toSpeechText("Abrí `Spotify`.")).toBe("Abrí Spotify.")
  })

  it("no lee JSON, etiquetas ni pilas de error", () => {
    const text = toSpeechText(
      'Falló: {"code":"ENOENT","path":"x"}\n    at open (node:fs:12:3)\n<artifact title="x">hola</artifact>'
    )
    expect(text).not.toMatch(/ENOENT|node:fs|artifact|[{}<>]/)
  })

  it("no lee hashes ni claves largas", () => {
    expect(
      toSpeechText("El commit 3f9a1c2b7d4e5f60718293a4 quedó listo.")
    ).toBe("El commit quedó listo.")
  })
})

describe("spokenText", () => {
  it("lee entera la respuesta final", () => {
    expect(spokenText(message("Listo, abrí Spotify."), true)).toBe(
      "Listo, abrí Spotify."
    )
  })

  it("antes de una acción solo dice una frase corta", () => {
    const long = `Voy a revisar ${"muchas cosas ".repeat(20)}.`
    expect(
      spokenText(
        message("Voy a revisarlo. Primero miro la carpeta y luego…", {
          tool: "fs_list"
        }),
        false
      )
    ).toBe("Voy a revisarlo.")
    expect(spokenText(message(long, { tool: "fs_list" }), false)).toBe("")
  })

  it("los pasos no se pegan entre sí", () => {
    expect(
      spokenText(
        message("Voy a abrirlo.", { tool: "pc_open_app" }, "Listo."),
        true
      )
    ).toBe("Voy a abrirlo. Listo.")
  })

  it("mientras llega, solo la primera frase completa (lo dicho no cambia)", () => {
    const partial = spokenText(message("Hoy hace sol. Mañana llue"), false)
    const done = spokenText(message("Hoy hace sol. Mañana llueve."), true)
    expect(partial).toBe("Hoy hace sol.")
    expect(done.startsWith(partial)).toBe(true)
  })

  it("una respuesta larga se corta y avisa", () => {
    const text = "Esta es una frase de ejemplo bastante larga. ".repeat(30)
    const spoken = spokenText(message(text), true)
    expect(spoken.length).toBeLessThan(520)
    expect(spoken).toMatch(/El resto está en pantalla\.$/)
  })
})

describe("spokenError", () => {
  it("una frase corta, nunca el texto del proveedor", () => {
    expect(
      spokenError(
        "El modelo no pudo responder: Provider returned error 503 upstream overloaded"
      )
    ).toBe("El modelo está saturado. Prueba en un rato.")
    expect(spokenError("ENOENT: no such file C:/x/y")).toBe(
      "Algo falló al responder. El detalle está en pantalla."
    )
    expect(
      spokenError("Conecta tu clave de OpenAI en Configuración → Proveedores.")
    ).toMatch(/clave/)
  })
})
