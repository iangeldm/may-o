// Copiado de may-o/src/features/battle-ai/libs/preview.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import { buildPreview, extractCode, hasPreview } from "./preview"

const answer = [
  "Aquí está:",
  "```html",
  "<h1>Hola</h1>",
  "```",
  "```css",
  "h1 { color: red; }",
  "```",
  "```javascript",
  "console.log('</script>')",
  "```"
].join("\n")

describe("extractCode", () => {
  it("junta los bloques por lenguaje", () => {
    expect(extractCode(answer)).toEqual({
      html: "<h1>Hola</h1>\n",
      css: "h1 { color: red; }\n",
      js: "console.log('</script>')\n"
    })
  })

  it("lee el último bloque aunque siga abierto", () => {
    expect(extractCode("```html\n<p>a medias").html).toBe("<p>a medias\n")
  })

  it("ignora otros lenguajes", () => {
    expect(hasPreview(extractCode("```python\nprint(1)\n```"))).toBe(false)
  })
})

describe("buildPreview", () => {
  it("arma un documento con el CSS y el JS", () => {
    const doc = buildPreview(extractCode(answer))
    expect(doc).toContain("<style>")
    expect(doc).toContain("<h1>Hola</h1>")
    expect(doc).toContain("<\\/script>")
  })

  it("respeta un documento HTML completo", () => {
    const doc = buildPreview({
      html: "<html><head></head><body><p>x</p></body></html>",
      css: "p{}",
      js: "1"
    })
    expect(doc).toMatch(/<style>\np\{\}<\/style><\/head>/)
    expect(doc).toMatch(/<script>\n1<\/script><\/body>/)
  })
})
