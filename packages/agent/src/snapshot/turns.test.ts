import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import {
  createCheckpoint,
  previewTurns,
  undoLast,
  undoTurns
} from "./checkpoints"

/* Volver a un mensaje sin git: deshacer varios turnos de una vez. */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-turns-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))
const discard = (target: string) =>
  Promise.resolve(rmSync(target, { recursive: true, force: true }))

/** Un turno que cambia `file` a `text` (guardando antes cómo estaba). */
async function turn(dir: string, id: string, file: string, text: string) {
  const checkpoint = createCheckpoint(dir, id)
  await checkpoint.before(file)
  writeFileSync(file, text)
  // createdAt distinto en cada turno (se ordenan por él).
  await new Promise((resolve) => setTimeout(resolve, 5))
}

describe("undoTurns", () => {
  it("deshace los turnos pedidos, del más nuevo al más viejo", async () => {
    const work = path.join(root, "w1")
    const dir = path.join(root, "c1")
    mkdirSync(work)
    const notes = path.join(work, "notas.txt")
    const extra = path.join(work, "nuevo.txt")
    writeFileSync(notes, "v0")
    await turn(dir, "t1", notes, "v1")
    await turn(dir, "t2", notes, "v2")
    await turn(dir, "t3", extra, "creado")
    await createCheckpoint(dir, "t3").before(notes)
    writeFileSync(notes, "v3")

    const preview = await previewTurns(dir, ["t2", "t3"])
    expect(preview?.changes).toEqual(
      expect.arrayContaining(["Quita nuevo.txt", "Restaura notas.txt"])
    )

    await undoTurns(dir, ["t2", "t3"], discard)
    // Como antes de t2: lo de t1 queda.
    expect(readFileSync(notes, "utf8")).toBe("v1")
    expect(existsSync(extra)).toBe(false)
    // Ya deshechos: no se repiten, y Deshacer sigue con t1.
    expect(await previewTurns(dir, ["t2", "t3"])).toBeNull()
    await undoLast(dir, discard)
    expect(readFileSync(notes, "utf8")).toBe("v0")
  })

  it("sin turnos que cambiaron algo, nada", async () => {
    expect(await previewTurns(path.join(root, "vacío"), ["x"])).toBeNull()
    expect(await undoTurns(path.join(root, "vacío"), ["x"], discard)).toBeNull()
  })
})
