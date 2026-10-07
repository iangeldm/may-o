import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import * as files from "./fs-ops"
import { globToRegExp, matchesGlob } from "./glob"
import { trim } from "./shell"
import { canAllowAlways, describeWorkTool } from "./work-labels"

/* Las operaciones de archivos, de verdad, en una carpeta temporal. */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-work-"))
const at = (...parts: string[]) => path.join(root, ...parts)
const context = {
  workspace: root,
  home: os.homedir(),
  systemRoot: "C:\\Windows"
}

afterAll(() => rmSync(root, { recursive: true, force: true }))

describe("fs-ops", () => {
  it("escribe (con carpetas), lee con números de línea y lista", async () => {
    const written = await files.writeText(at("src", "app.ts"), "uno\ndos\ntres")
    expect(written.created).toBe(true)
    const read = await files.readText(at("src", "app.ts"), 2, 1)
    expect(read.content).toBe("2\tdos")
    expect(read.totalLines).toBe(3)
    const list = await files.listDir(root, 2)
    expect(list.tree).toContain("src/")
    expect(list.tree).toContain("app.ts")
  })

  it("edita un texto único y se niega si se repite", async () => {
    await files.writeText(at("nota.md"), "hola mundo\nhola de nuevo\n")
    await expect(files.editText(at("nota.md"), "hola", "chao")).rejects.toThrow(
      /2 veces/
    )
    await files.editText(at("nota.md"), "hola mundo", "chao mundo")
    expect(readFileSync(at("nota.md"), "utf8")).toBe(
      "chao mundo\nhola de nuevo\n"
    )
    await files.editText(at("nota.md"), "o", "0", true)
    expect(readFileSync(at("nota.md"), "utf8")).not.toContain("o")
  })

  it("respeta los finales de línea de Windows al editar", async () => {
    writeFileSync(at("crlf.txt"), "a\r\nb\r\nc")
    await files.editText(at("crlf.txt"), "a\nb", "x\ny")
    expect(readFileSync(at("crlf.txt"), "utf8")).toBe("x\r\ny\r\nc")
  })

  it("mueve dentro de una carpeta y no sobrescribe al copiar", async () => {
    await files.makeDir(at("destino"))
    const moved = await files.move(at("nota.md"), at("destino"))
    expect(moved.to).toBe(at("destino", "nota.md"))
    await files.writeText(at("otra.md"), "x")
    await files.copy(at("otra.md"), at("destino"))
    await expect(files.copy(at("otra.md"), at("destino"))).rejects.toThrow(
      /Ya existe/
    )
  })

  it("busca por nombre y por contenido", async () => {
    const found = await files.findFiles(root, "*.md")
    expect(found.matches.map((file) => path.basename(file)).sort()).toEqual([
      "nota.md",
      "otra.md",
      "otra.md"
    ])
    const grep = await files.grepFiles(root, "cha0 mund0", "*.md")
    expect(grep.matches[0]?.line).toBe(1)
  })

  it("se niega a leer binarios y a tocar el sistema", async () => {
    writeFileSync(at("img.bin"), Buffer.from([0, 1, 2, 0, 3]))
    await expect(files.readText(at("img.bin"))).rejects.toThrow(/binario/)
    expect(() => files.target("C:\\Windows\\System32", context)).toThrow(
      /sistema/
    )
  })
})

describe("glob", () => {
  it("convierte patrones sencillos", () => {
    expect(globToRegExp("*.ts").test("app.ts")).toBe(true)
    expect(matchesGlob("src\\deep\\x.test.ts", "src/**/*.ts")).toBe(true)
    expect(matchesGlob("a/b/informe-2026.docx", "informe*.{docx,pdf}")).toBe(
      true
    )
    expect(matchesGlob("a/b/foto.png", "*.pdf")).toBe(false)
  })
})

describe("salida de comandos", () => {
  it("guarda el principio y el final de una salida larga", () => {
    const long = `${"a".repeat(100)}MEDIO${"z".repeat(100)}`
    const { text, truncated } = trim(long, 60)
    expect(truncated).toBe(true)
    expect(text.startsWith("a")).toBe(true)
    expect(text.endsWith("z")).toBe(true)
    expect(text).not.toContain("MEDIO")
  })
})

describe("work-labels", () => {
  it("cuenta los pasos como una persona", () => {
    expect(
      describeWorkTool("fs_mkdir", { path: "C:\\x\\Facturas" })?.label
    ).toBe("Creó la carpeta Facturas")
    expect(describeWorkTool("fs_delete", { path: "Facturas" })?.intent).toBe(
      "borrar Facturas"
    )
    expect(describeWorkTool("read_url", {})).toBeNull()
  })

  it("«Sí, siempre» solo para comandos que no son peligrosos", () => {
    expect(canAllowAlways("sh_run", { command: "npm install" })).toBe(true)
    expect(canAllowAlways("sh_run", { command: "rm -rf x" })).toBe(false)
    expect(canAllowAlways("fs_delete", { path: "x" })).toBe(false)
    expect(canAllowAlways("gmail__send", {})).toBe(true)
  })
})
