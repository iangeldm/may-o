import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { parseCommand, suggestCommands, unknownCommand } from "./commands"
import {
  attachMentions,
  listFiles,
  listFolders,
  mentionAtEnd,
  suggestFiles
} from "./mentions"
import { parseModelId } from "./providers"
import { describeTool, diffLines, previewOf } from "./tool-text"

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-cli-unit-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))

describe("comandos", () => {
  it("reconoce los de la terminal y los del motor", () => {
    const model = parseCommand("/model ollama:qwen3")
    expect(model?.command.name).toBe("models")
    expect(model?.args).toBe("ollama:qwen3")
    expect(parseCommand("/quit")?.command.name).toBe("exit")
    expect(parseCommand("/clear")?.command.name).toBe("clear")
    expect(parseCommand("/nada")).toBeNull()
    expect(parseCommand("hola /help")).toBeNull()
    expect(parseCommand("/init")?.command.engine).toBe(true)
    expect(parseCommand("/undo")?.command.engine).toBeUndefined()
    expect(
      suggestCommands("mo")
        .map((item) => item.name)
        .slice(0, 2)
        .sort()
    ).toEqual(["mode", "models"])
    // Un comando que no existe se avisa; una ruta no es un comando.
    expect(unknownCommand("/provders")?.suggestion).toBe("providers")
    expect(unknownCommand("/usr/bin/env")).toBeNull()
    expect(unknownCommand("/help")).toBeNull()
  })
})

describe("@archivos", () => {
  const folder = path.join(root, "proyecto")
  mkdirSync(path.join(folder, "src"), { recursive: true })
  mkdirSync(path.join(folder, "node_modules", "x"), { recursive: true })
  writeFileSync(path.join(folder, "src", "app.ts"), "export const a = 1\n")
  writeFileSync(path.join(folder, "README.md"), "# Hola\n")
  writeFileSync(path.join(folder, "node_modules", "x", "i.js"), "")

  it("lista sin node_modules y sugiere por nombre", () => {
    const files = listFiles(folder)
    expect(files.sort()).toEqual(["README.md", "src/app.ts"])
    expect(suggestFiles(files, "app")).toEqual(["src/app.ts"])
    expect(suggestFiles(files, "src/")).toEqual(["src/app.ts"])
  })

  it("encuentra la @ que se está escribiendo", () => {
    expect(mentionAtEnd("revisa @src/ap")).toBe("src/ap")
    expect(mentionAtEnd("revisa @")).toBe("")
    expect(mentionAtEnd("correo@ejemplo")).toBeNull()
    expect(mentionAtEnd("revisa @a.ts y")).toBeNull()
  })

  it("adjunta los que existen (una vez) e ignora los demás", () => {
    const attached = attachMentions(
      "mira @src/app.ts, @no-existe.ts y @src/app.ts",
      folder
    )
    expect(attached).toEqual([
      { path: "src/app.ts", kind: "file", content: "export const a = 1\n" }
    ])
  })

  it("una carpeta trae su árbol y sus archivos chicos; lo sensible no", () => {
    writeFileSync(path.join(folder, "src", ".env"), "TOKEN=secreto\n")
    expect(listFolders(listFiles(folder))).toEqual(["src/"])
    const [src] = attachMentions("revisa @src/", folder)
    expect(src?.kind).toBe("folder")
    expect(src?.content).toContain("app.ts")
    expect(src?.content).toContain("export const a = 1")
    expect(src?.content).not.toContain("secreto")
    expect(attachMentions("mira @src/.env", folder)).toEqual([])
    expect(attachMentions("mira @../fuera.txt", folder)).toEqual([])
  })
})

describe("herramientas en una línea", () => {
  it("describe y previsualiza", () => {
    expect(describeTool("sh_run", { command: "git status" })).toBe(
      "$ git status"
    )
    expect(describeTool("fs_edit", { path: "a.ts" })).toBe("editar a.ts")
    expect(describeTool("rara", {})).toBe("rara")
    expect(
      previewOf("fs_edit", { oldText: "a", newText: "b" }).map((l) => l.text)
    ).toEqual(["-a", "+b"])
    const diff = "--- a\n+++ b\n@@ -1 +1 @@\n-viejo\n+nuevo\n contexto"
    expect(diffLines(diff).map((line) => line.kind)).toEqual([
      "hunk",
      "del",
      "add",
      "ctx"
    ])
  })

  it("lee el id del modelo como el escritorio", () => {
    expect(parseModelId("ollama:qwen3:8b")).toEqual({
      source: "ollama",
      modelId: "qwen3:8b"
    })
    expect(parseModelId("google/gemma-4:free")).toEqual({
      source: "openrouter",
      modelId: "google/gemma-4:free"
    })
  })
})
