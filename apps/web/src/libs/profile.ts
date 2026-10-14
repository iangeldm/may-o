import { cache } from "react"
import "server-only"
import { api } from "@/libs/api/server"
import type { Profile } from "@/types/profile"

// `cache`: una sola petición por render aunque varios lo pidan.
const loadProfile = cache((): Promise<Profile | null> =>
  api.get<Profile>("/profile").catch(() => null)
)

/** El perfil de quien tiene la sesión (sin claves), o `null`. */
export async function getProfile(): Promise<Profile | null> {
  return loadProfile()
}
