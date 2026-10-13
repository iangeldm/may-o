import "server-only"
import { getChats } from "@/features/chat/actions/get-chats"
import { getProjectList } from "@/features/chat/actions/get-project-list"
import { getWorkProfile } from "@/features/work/server"
import { getProfile } from "@/libs/profile"
import type { ShellData } from "../types"

/**
 * Lo que toda página privada carga para su marco. `null` sin sesión.
 * `offline`: las de Work, que sin red siguen con la copia del perfil (y sin
 * chats de la cuenta).
 */
export async function loadShell(
  options: { offline?: boolean } = {}
): Promise<ShellData | null> {
  const profile = await (options.offline ? getWorkProfile() : getProfile())
  if (!profile) return null

  const [chats, projects] = await Promise.all([getChats(), getProjectList()])
  return { profile, chats, projects }
}
