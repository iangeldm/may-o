import "server-only"
import { getChats } from "@/features/chat/actions/get-chats"
import { getProjectList } from "@/features/chat/actions/get-project-list"
import { getProfile } from "@/libs/profile"
import type { ShellData } from "../types"

/** Lo que toda página privada carga para su marco. `null` sin sesión. */
export async function loadShell(): Promise<ShellData | null> {
  const profile = await getProfile()
  if (!profile) return null

  const [chats, projects] = await Promise.all([getChats(), getProjectList()])
  return { profile, chats, projects }
}
