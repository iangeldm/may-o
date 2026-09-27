import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Profile } from "@/types/profile"
import { loadShell } from "./load-shell"

const mocks = vi.hoisted(() => ({
  getProfile: vi.fn(),
  getChats: vi.fn(),
  getProjectList: vi.fn()
}))

vi.mock("@/libs/profile", () => ({ getProfile: mocks.getProfile }))
vi.mock("@/features/chat/actions/get-chats", () => ({
  getChats: mocks.getChats
}))
vi.mock("@/features/chat/actions/get-project-list", () => ({
  getProjectList: mocks.getProjectList
}))

beforeEach(() => {
  vi.clearAllMocks()
  mocks.getChats.mockResolvedValue([{ id: "c1", title: "Hola", project: null }])
  mocks.getProjectList.mockResolvedValue([{ id: "p1", name: "Tesis" }])
})

describe("loadShell", () => {
  it("sin sesión devuelve null y no pide nada más", async () => {
    mocks.getProfile.mockResolvedValue(null)
    expect(await loadShell()).toBeNull()
    expect(mocks.getChats).not.toHaveBeenCalled()
  })

  it("con sesión junta el perfil, los chats y los proyectos", async () => {
    const profile = { id: "u1" } as Profile
    mocks.getProfile.mockResolvedValue(profile)
    expect(await loadShell()).toEqual({
      profile,
      chats: [{ id: "c1", title: "Hola", project: null }],
      projects: [{ id: "p1", name: "Tesis" }]
    })
  })
})
