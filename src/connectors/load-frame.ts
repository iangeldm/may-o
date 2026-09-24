import "server-only"
import { getChats } from "@/features/chat"
import { getProjectList } from "@/features/projects"
import { getProfile } from "@/libs/profile"
import type { FrameData } from "./app-shell"

/**
 * Lo que carga toda página privada para su marco: el perfil, las
 * conversaciones y los proyectos del sidebar. `null` sin sesión.
 */
export async function loadFrame(): Promise<FrameData | null> {
  const profile = await getProfile()
  if (!profile) return null

  const [chats, projects] = await Promise.all([getChats(), getProjectList()])
  return { profile, chats, projects }
}
