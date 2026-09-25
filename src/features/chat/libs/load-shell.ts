import "server-only"
import { getProfile } from "@/libs/profile"
import { getChats } from "../actions/get-chats"
import { getProjectList } from "../actions/get-project-list"
import type { ShellData } from "../types"

/** Lo que toda página privada carga para su marco. `null` sin sesión. */
export async function loadShell(): Promise<ShellData | null> {
  const profile = await getProfile()
  if (!profile) return null

  const [chats, projects] = await Promise.all([getChats(), getProjectList()])
  return { profile, chats, projects }
}
