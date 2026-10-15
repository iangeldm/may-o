import { closeStores } from "@may-o/agent"
import { type ScriptStep, scriptedModel } from "@may-o/agent/testing"
import { execFileSync } from "node:child_process"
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
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"
import type { Profile } from "@/types/profile"

/*
 * POST /api/work de punta a punta, sin red: el perfil y el modelo son de
 * mentira (modelo guionado), May-O Server no responde y todo lo demás es lo
 * real (validación, conversación en SQLite, motor, herramientas en una
 * carpeta temporal, stream de UI).
 */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-route-"))
// Los proyectos y sus worktrees, fuera de los datos de May-O.
const outside = mkdtempSync(path.join(os.tmpdir(), "mayo-route-repo-"))
process.env.MAYO_WORKTREES = path.join(outside, "worktrees")
process.env.MAYO_USER_DATA = root
process.env.NEXT_PUBLIC_ENABLE_LOCAL_MODELS = "true"

const USER = "11111111-1111-4111-8111-111111111111"
const state: { profile: Profile | null; script: ScriptStep[]; error?: string } =
  { profile: null, script: [] }

vi.mock("@/features/work/libs/work-profile", () => ({
  getWorkProfile: async () => state.profile
}))
vi.mock("@/libs/ai/server/work-model", () => ({
  // Sin modelo de imágenes elegido: image_generate no existe.
  resolveImageModel: async () => null,
  resolveWorkModel: async (id: string) =>
    state.error
      ? { error: state.error }
      : {
          model: scriptedModel(state.script),
          source: id.split(":")[0],
          modelId: id,
          direct: true,
          spendWarning: null
        }
}))
// May-O Server no está: skills, conectores y uso fallan y se siguen sin ellos.
vi.mock("@/libs/api/server", () => {
  const offline = () => Promise.reject(new Error("sin red"))
  return {
    api: {
      get: offline,
      post: offline,
      put: offline,
      patch: offline,
      delete: offline,
      request: offline
    },
    OAUTH_RETURN: { header: "x-app-return", value: "" },
    apiError: (error: Error) => ({ error: error.message })
  }
})

const { POST } = await import("../../../../app/api/work/route")

afterAll(() => {
  closeStores()
  rmSync(root, { recursive: true, force: true })
  rmSync(outside, { recursive: true, force: true, maxRetries: 5 })
})

beforeEach(() => {
  state.profile = { id: USER, defaultModel: "ollama:qwen3" } as Profile
  state.script = [{ text: "Listo." }]
  state.error = undefined
})

function turn(body: Record<string, unknown>) {
  return POST(
    new Request("http://127.0.0.1:47831/api/work", {
      method: "POST",
      body: JSON.stringify({
        id: "voz",
        message: {
          id: crypto.randomUUID(),
          role: "user",
          parts: [{ type: "text", text: "hola" }]
        },
        trigger: "submit-message",
        model: "ollama:qwen3",
        voice: true,
        tools: true,
        workspace: root,
        ...body
      })
    })
  )
}

describe("POST /api/work", () => {
  it("sin sesión responde 401", async () => {
    state.profile = null
    const response = await turn({})
    expect(response.status).toBe(401)
  })

  it("un cuerpo inválido responde 400 con el campo", async () => {
    const response = await turn({ trigger: "borrar-todo" })
    expect(response.status).toBe(400)
    expect(await response.text()).toBe("Petición no válida (trigger).")
  })

  it("un modelo que no se puede usar responde 400 con el motivo", async () => {
    state.error = "Pega tu clave de Anthropic."
    const response = await turn({ model: "anthropic:claude" })
    expect(response.status).toBe(400)
    expect(await response.text()).toBe("Pega tu clave de Anthropic.")
  })

  it("responde en streaming y guarda la conversación en el equipo", async () => {
    state.script = [
      {
        tools: [
          {
            name: "fs_write",
            input: { path: "nota.txt", content: "hecho por Mayo" }
          }
        ]
      },
      { text: "Escribí nota.txt." }
    ]
    const response = await turn({})
    expect(response.status).toBe(200)
    const stream = await response.text()
    expect(stream).toContain("Escribí nota.txt.")
    expect(readFileSync(path.join(root, "nota.txt"), "utf8")).toBe(
      "hecho por Mayo"
    )
    // El paso y la respuesta quedaron en SQLite (sin May-O Server).
    const { readMessages } = await import("./local-store")
    const saved = await readMessages(USER, "voz")
    expect(saved.at(-1)?.role).toBe("assistant")
    expect(JSON.stringify(saved.at(-1)?.parts)).toContain("Escribí nota.txt.")
  })
})

describe("POST /api/work con worktree", () => {
  it("lo crea con el primer mensaje, trabaja ahí y se puede traer y soltar", async () => {
    const repo = path.join(outside, "tienda")
    mkdirSync(repo)
    const git = (cwd: string, ...args: string[]) =>
      execFileSync("git", args, { cwd, encoding: "utf8" })
    git(repo, "init", "-q")
    git(repo, "config", "user.email", "e2e@mayo.test")
    git(repo, "config", "user.name", "Prueba")
    writeFileSync(path.join(repo, "README.md"), "Tienda\n")
    git(repo, "add", ".")
    git(repo, "commit", "-qm", "inicio")

    const { createProject, deleteThread, getThread } =
      await import("./local-store")
    const { bringWorktree, placeFolder, releaseWorktrees } =
      await import("./worktrees")
    const project = await createProject(USER, { name: "Tienda", folder: repo })
    const id = crypto.randomUUID()
    state.script = [
      {
        tools: [
          {
            name: "fs_write",
            input: { path: "precios.txt", content: "café 2" }
          }
        ]
      },
      { text: "Hecho." }
    ]
    const response = await turn({
      id,
      projectId: project?.id,
      voice: false,
      workspace: null,
      worktree: true,
      message: {
        id: crypto.randomUUID(),
        role: "user",
        parts: [{ type: "text", text: "/code Agrega los precios" }]
      }
    })
    expect(response.status).toBe(200)
    expect(await response.text()).toContain("Hecho.")

    const thread = await getThread(USER, id)
    const worktree = thread?.worktree
    expect(worktree?.branch).toMatch(/^mayo\/agrega-los-precios-/)
    expect(worktree?.folder.startsWith(path.join(outside, "worktrees"))).toBe(
      true
    )
    // Escribió en el worktree; la carpeta del proyecto no se tocó.
    expect(
      readFileSync(path.join(worktree!.folder, "precios.txt"), "utf8")
    ).toBe("café 2")
    expect(existsSync(path.join(repo, "precios.txt"))).toBe(false)
    // La revisión y la rama de esa conversación miran el worktree.
    expect(await placeFolder(USER, project!.id, id)).toBe(worktree!.folder)
    expect(await placeFolder(USER, project!.id, null)).toBe(repo)

    expect(await bringWorktree(USER, id)).toEqual({ files: ["precios.txt"] })
    expect(readFileSync(path.join(repo, "precios.txt"), "utf8")).toBe("café 2")

    // Al borrar la conversación, un worktree con cambios sin commit se queda.
    await releaseWorktrees(USER, [(await deleteThread(USER, id))!])
    expect(existsSync(worktree!.folder)).toBe(true)
  })

  it("un repo sin commits responde 400 y no deja la conversación", async () => {
    const repo = path.join(outside, "vacio")
    mkdirSync(repo)
    execFileSync("git", ["init", "-q"], { cwd: repo })
    const { createProject, getThread } = await import("./local-store")
    const project = await createProject(USER, { name: "Vacío", folder: repo })
    const id = crypto.randomUUID()
    const response = await turn({
      id,
      projectId: project?.id,
      voice: false,
      workspace: null,
      worktree: true
    })
    expect(response.status).toBe(400)
    expect(await response.text()).toMatch(/no tiene commits/)
    expect(await getThread(USER, id)).toBeNull()
  })
})
