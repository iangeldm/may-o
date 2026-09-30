import { tool } from "ai"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { z } from "zod"
import { SITE } from "@/config/site"
import type { Profile } from "@/types/profile"
import { buildAssistantContext } from "./assistant-context"

/* Cada feature se reemplaza por una versión falsa: aquí solo se prueba cómo
 * se juntan sus partes. */
const mocks = vi.hoisted(() => ({
  loadMcpTools: vi.fn(),
  loadAllowedTools: vi.fn(),
  projectTools: vi.fn(),
  buildProjectContext: vi.fn()
}))

vi.mock("./system-prompt", () => ({ buildSystemPrompt: () => "BASE" }))
vi.mock("./artifact-tool", () => ({
  artifactPrompt: (withTool: boolean) =>
    withTool ? "ARTEFACTOS-HERRAMIENTA" : "ARTEFACTOS-ETIQUETA",
  artifactTool: () => ({ artifact: fakeTool(false) })
}))
vi.mock("@/features/projects/server", () => ({
  buildProjectContext: mocks.buildProjectContext,
  projectTools: mocks.projectTools
}))
vi.mock("@/features/skills/server", () => ({
  loadChatSkills: async () => ({ available: [], forced: null }),
  buildSkillsPrompt: () => "",
  skillTools: () => ({})
}))
vi.mock("@/features/tools/server", () => ({
  loadAllowedTools: mocks.loadAllowedTools,
  loadMcpTools: mocks.loadMcpTools,
  webTools: () => ({ read_url: fakeTool(false) })
}))
vi.mock("@/features/voice/server", () => ({ VOICE_PROMPT: "VOZ" }))

function fakeTool(needsApproval: boolean) {
  return tool({
    description: "prueba",
    inputSchema: z.object({}),
    needsApproval,
    execute: async () => ({})
  })
}

const INPUT = {
  profile: {} as Profile,
  chatId: "chat",
  projectId: null,
  skillId: null,
  question: "hola",
  credentials: [],
  canUseTools: true,
  voice: false
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.loadAllowedTools.mockResolvedValue(new Set())
  mocks.loadMcpTools.mockResolvedValue({ mcp__write: fakeTool(true) })
  mocks.projectTools.mockReturnValue({ remember: fakeTool(true) })
  mocks.buildProjectContext.mockResolvedValue("PROYECTO")
})

describe("buildAssistantContext", () => {
  it("sin herramientas en el modelo no carga ninguna", async () => {
    const context = await buildAssistantContext({
      ...INPUT,
      canUseTools: false
    })
    expect(context.tools).toBeUndefined()
    expect(context.system).toContain("ARTEFACTOS-ETIQUETA")
    expect(mocks.loadMcpTools).not.toHaveBeenCalled()
    expect(mocks.loadAllowedTools).not.toHaveBeenCalled()
  })

  it("junta las herramientas de cada feature", async () => {
    const context = await buildAssistantContext({
      ...INPUT,
      projectId: "p1"
    })
    expect(Object.keys(context.tools ?? {}).sort()).toEqual([
      "artifact",
      "mcp__write",
      "read_url",
      "remember"
    ])
    expect(context.system).toBe("BASE\n\nARTEFACTOS-HERRAMIENTA\n\nPROYECTO")
  })

  it("fuera de un proyecto no usa sus herramientas ni su contexto", async () => {
    const context = await buildAssistantContext(INPUT)
    expect(mocks.projectTools).not.toHaveBeenCalled()
    expect(mocks.buildProjectContext).not.toHaveBeenCalled()
    expect(context.system).toBe("BASE\n\nARTEFACTOS-HERRAMIENTA")
  })

  it("en modo voz quita las que piden permiso y cambia artefactos por voz", async () => {
    const context = await buildAssistantContext({
      ...INPUT,
      projectId: "p1",
      voice: true
    })
    expect(Object.keys(context.tools ?? {})).toEqual(["read_url"])
    expect(context.system).toContain("VOZ")
    expect(context.system).not.toContain("ARTEFACTOS")
  })

  it("en modo automático ninguna herramienta pide permiso", async () => {
    const context = await buildAssistantContext({
      ...INPUT,
      projectId: "p1",
      autoApprove: true
    })
    const asking = Object.values(context.tools ?? {}).filter(
      (tool) => tool.needsApproval
    )
    expect(asking).toEqual([])
    expect(context.tools).toHaveProperty("mcp__write")
  })

  it("no pasa del máximo ni parte un conector, y avisa cuál no cupo", async () => {
    const many = Object.fromEntries(
      Array.from({ length: SITE.ai.maxTools }, (_, index) => [
        `notion__t${index}`,
        fakeTool(false)
      ])
    )
    mocks.loadMcpTools.mockResolvedValue({
      canva__design: fakeTool(false),
      ...many
    })
    const context = await buildAssistantContext(INPUT)
    const names = Object.keys(context.tools ?? {})
    expect(names.length).toBeLessThanOrEqual(SITE.ai.maxTools)
    expect(names).toContain("artifact")
    expect(names).toContain("canva__design")
    expect(names.some((name) => name.startsWith("notion__"))).toBe(false)
    expect(context.system).toContain("no caben en esta respuesta")
    expect(context.system).toContain("notion")
  })
})
