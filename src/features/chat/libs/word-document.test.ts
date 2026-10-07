import { Paragraph, Table } from "docx"
import { describe, expect, it } from "vitest"
import { markdownBlocks, wordDocument } from "./word-document"

const REPORT = `# Informe de ventas

Todo **bien** y _estable_. Ver [detalle](https://ejemplo.com).

| Mes | Ventas |
| --- | --- |
| Enero | 120 |

1. Uno
2. Dos
   - Sub

> Una cita

\`\`\`
const a = 1
\`\`\`

---`

describe("markdownBlocks", () => {
  it("convierte cada bloque de Markdown en párrafos y tablas de Word", () => {
    const blocks = markdownBlocks(REPORT)
    expect(blocks.filter((block) => block instanceof Table)).toHaveLength(1)
    // título, párrafo, 3 elementos de lista, cita, código y línea.
    expect(blocks.filter((block) => block instanceof Paragraph)).toHaveLength(8)
  })

  it("un texto vacío no da bloques", () => {
    expect(markdownBlocks("")).toEqual([])
  })
})

describe("wordDocument", () => {
  it("crea un archivo .docx (un zip de Word)", async () => {
    const blob = await wordDocument(REPORT, "Informe")
    const bytes = new Uint8Array(await blob.arrayBuffer())
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe("PK")
    expect(bytes.length).toBeGreaterThan(1000)
  })
})
