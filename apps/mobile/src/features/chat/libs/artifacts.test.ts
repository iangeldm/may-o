// Copiado de may-o/src/features/chat/libs/artifacts.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import type { ChatMessage } from "../types"
import {
  artifactFileName,
  artifactPage,
  messageArtifacts,
  splitArtifacts,
  withoutArtifacts
} from "./artifacts"

const PAGE = `Aquí está tu landing:

<artifact type="html" title="Landing de café">
<!DOCTYPE html><h1>Hola</h1>
</artifact>

¿Quieres otro color?`

describe("splitArtifacts", () => {
  it("sin etiqueta, todo es texto", () => {
    expect(splitArtifacts("Hola **mundo**", "m")).toEqual([
      { kind: "text", text: "Hola **mundo**" }
    ])
  })

  it("separa el texto de antes, el artefacto y el texto de después", () => {
    const segments = splitArtifacts(PAGE, "m:0")
    expect(segments.map((segment) => segment.kind)).toEqual([
      "text",
      "artifact",
      "text"
    ])
    expect(segments[1]).toEqual({
      kind: "artifact",
      artifact: {
        id: "m:0:0",
        type: "html",
        title: "Landing de café",
        content: "<!DOCTYPE html><h1>Hola</h1>",
        complete: true
      }
    })
  })

  it("mientras se escribe, queda incompleto y sin el cierre a medias", () => {
    const [, segment] = splitArtifacts(
      'Va:\n<artifact type="html" title="Juego">\n<canvas></canvas>\n</arti',
      "m"
    )
    expect(segment).toMatchObject({
      kind: "artifact",
      artifact: { content: "<canvas></canvas>", complete: false }
    })
  })

  it("no muestra una etiqueta de apertura a medias", () => {
    expect(splitArtifacts("Te lo preparo:\n<artifact type=", "m")).toEqual([
      { kind: "text", text: "Te lo preparo:\n" }
    ])
    expect(splitArtifacts("Uso <b>negrita</b>", "m")).toEqual([
      { kind: "text", text: "Uso <b>negrita</b>" }
    ])
  })

  it("quita el bloque ``` que algunos modelos agregan adentro", () => {
    const [segment] = splitArtifacts(
      '<artifact type="markdown" title="Informe">\n```markdown\n# Hola\n```\n</artifact>',
      "m"
    )
    expect(segment).toMatchObject({
      artifact: { type: "markdown", content: "# Hola" }
    })
  })

  it("numera varios artefactos y usa html si el tipo no se conoce", () => {
    const segments = splitArtifacts(
      '<artifact title="A">a</artifact><artifact type="react" title="B">b</artifact>',
      "m"
    )
    expect(
      segments.map((segment) =>
        segment.kind === "artifact"
          ? [segment.artifact.id, segment.artifact.type]
          : null
      )
    ).toEqual([
      ["m:0", "html"],
      ["m:1", "html"]
    ])
  })
})

describe("messageArtifacts", () => {
  const toolPart = (state: string, input: object) => ({
    type: "tool-artifact",
    toolCallId: "call-1",
    state,
    input
  })

  it("lee la herramienta artifact, también a medio escribir", () => {
    const message = {
      id: "m",
      role: "assistant",
      parts: [
        { type: "text", text: "Aquí va:" },
        toolPart("input-streaming", { type: "html", title: "Juego" })
      ]
    } as unknown as ChatMessage
    expect(messageArtifacts(message)).toEqual([
      {
        id: "call-1",
        type: "html",
        title: "Juego",
        content: "",
        complete: false
      }
    ])
  })

  it("junta los de la herramienta y los del texto, en orden", () => {
    const message = {
      id: "m",
      role: "assistant",
      parts: [
        toolPart("output-available", {
          type: "markdown",
          title: "Informe",
          content: "# Hola"
        }),
        { type: "text", text: PAGE }
      ]
    } as unknown as ChatMessage
    expect(
      messageArtifacts(message).map((artifact) => [
        artifact.title,
        artifact.complete
      ])
    ).toEqual([
      ["Informe", true],
      ["Landing de café", true]
    ])
  })

  it("una llamada terminada sin contenido no cuenta (el modelo la repite)", () => {
    const message = {
      id: "m",
      role: "assistant",
      parts: [toolPart("output-available", {})]
    } as unknown as ChatMessage
    expect(messageArtifacts(message)).toEqual([])
  })

  it("ignora las demás herramientas", () => {
    const message = {
      id: "m",
      role: "assistant",
      parts: [{ ...toolPart("output-available", {}), type: "tool-read_url" }]
    } as unknown as ChatMessage
    expect(messageArtifacts(message)).toEqual([])
  })
})

describe("withoutArtifacts", () => {
  it("cambia el código por el título", () => {
    expect(withoutArtifacts(PAGE)).toBe(
      "Aquí está tu landing:\n\n\nLanding de café.\n\n\n¿Quieres otro color?"
    )
  })
})

describe("artifactPage", () => {
  const artifact = (type: "html" | "markdown", content: string) => ({
    id: "a",
    type,
    title: "Ventas <2026>",
    content,
    complete: true
  })

  it("mete el respaldo de localStorage dentro de <head>", () => {
    const html = artifactPage(
      artifact("html", "<!DOCTYPE html><html><head><title>A</title>")
    )
    expect(html.startsWith("<!DOCTYPE html><html><head><script>")).toBe(true)
  })

  it("sin <head>, va después del doctype (si no, la página cae en modo quirks)", () => {
    expect(artifactPage(artifact("html", "<!doctype html><p>A</p>"))).toMatch(
      /^<!doctype html><script>.*<\/script><p>A<\/p>$/
    )
    expect(artifactPage(artifact("html", "<p>A</p>"))).toMatch(
      /^<script>.*<p>A<\/p>$/
    )
  })

  it("un documento es una hoja blanca con su título escapado", () => {
    const page = artifactPage(
      artifact("markdown", "# Informe\n\n| A |\n| --- |\n| 1 |")
    )
    expect(page).toContain("<title>Ventas &lt;2026&gt;</title>")
    expect(page).toContain("<h1>Informe</h1>")
    expect(page).toContain("<table>")
    expect(page).toContain("background: #fff")
    expect(page).not.toContain("<script>")
  })
})

describe("artifactFileName", () => {
  it("arma un nombre de archivo sin tildes ni espacios", () => {
    expect(
      artifactFileName({
        id: "",
        type: "html",
        title: "Landing de Café!",
        content: "",
        complete: true
      })
    ).toBe("landing-de-cafe.html")
  })
})

describe("una página sin la etiqueta <artifact>", () => {
  const artifacts = (text: string, done = true) =>
    splitArtifacts(text, "m", done).flatMap((segment) =>
      segment.kind === "artifact" ? [segment.artifact] : []
    )

  it("en un bloque ```html con página completa se vuelve artefacto", () => {
    const [page] = artifacts(
      "Aquí va:\n\n```html\n<!DOCTYPE html><html><head><title>Tetris</title></head><body></body></html>\n```\n\n¿Algo más?"
    )
    expect(page).toMatchObject({
      type: "html",
      title: "Tetris",
      complete: true
    })
    expect(page.content.startsWith("<!DOCTYPE html>")).toBe(true)
  })

  it("suelta, con <style> o <script>, toma su título del encabezado", () => {
    const text =
      "## Artefacto: Tetris Replica\n\n**Tipo:** html\n\n<p>Un juego.</p>\n<ul>\n  <li>Piezas</li>\n</ul>\n<style>body{margin:0}</style>\n<script>start()</script>"
    const [page] = artifacts(text)
    expect(page.title).toBe("Tetris Replica")
    expect(page.content.startsWith("<p>Un juego.</p>")).toBe(true)
    expect(page.content).toContain("<script>start()</script>")
  })

  it("mientras se escribe está incompleta; al terminar, lista", () => {
    const text = "Listo:\n\n<!DOCTYPE html><html><body><canvas></canvas>"
    expect(artifacts(text, false)[0].complete).toBe(false)
    expect(artifacts(text, true)[0].complete).toBe(true)
  })

  it("un ejemplo corto o código en línea sigue en el chat", () => {
    expect(
      artifacts("Usa `<script>` así:\n\n```html\n<button>Hola</button>\n```")
    ).toEqual([])
    expect(artifacts("Pon `<style>` en el `<head>`.")).toEqual([])
  })

  it("una etiqueta <artifact> sin cerrar queda lista al terminar la respuesta", () => {
    const text = '<artifact type="html" title="Juego"><p>Hola</p>'
    expect(artifacts(text, false)[0].complete).toBe(false)
    expect(artifacts(text, true)[0].complete).toBe(true)
  })
})
