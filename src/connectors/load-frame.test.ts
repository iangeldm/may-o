import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Profile } from "@/types/profile"
import { loadFrame } from "./load-frame"

const mocks = vi.hoisted(() => ({
  getProfile: vi.fn(),
  getChats: vi.fn(),
  getProjectList: vi.fn()
}))

vi.mock("@/libs/profile", () => ({ getProfile: mocks.getProfile }))
vi.mock("@/features/chat", () => ({ getChats: mocks.getChats }))
vi.mock("@/features/projects", () => ({
  getProjectList: mocks.getProjectList
}))

beforeEach(() => {
  vi.clearAllMocks()
  mocks.getChats.mockResolvedValue([{ id: "c1", title: "Hola", project: null }])
  mocks.getProjectList.mockResolvedValue([{ id: "p1", name: "Tesis" }])
})

describe("loadFrame", () => {
  it("sin sesión devuelve null y no pide nada más", async () => {
    mocks.getProfile.mockResolvedValue(null)
    expect(await loadFrame()).toBeNull()
    expect(mocks.getChats).not.toHaveBeenCalled()
  })

  it("con sesión junta el perfil, los chats y los proyectos", async () => {
    const profile = { id: "u1" } as Profile
    mocks.getProfile.mockResolvedValue(profile)
    expect(await loadFrame()).toEqual({
      profile,
      chats: [{ id: "c1", title: "Hola", project: null }],
      projects: [{ id: "p1", name: "Tesis" }]
    })
  })
})
