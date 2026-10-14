import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import "server-only"
import { api } from "@/libs/api/server"
import type { Profile } from "@/types/profile"
import { userDir } from "./local-store"
import { workUser } from "./work-user"

/*
 * El perfil para Work, la voz y los trabajos programados. Con red, el de May-O
 * Server (y se guarda una copia en el equipo). Sin red, esa copia, si es de la
 * misma persona de la sesión: así Work funciona sin conexión con un modelo
 * local. Una sesión rechazada por el server (401) no usa la copia.
 */

export async function getWorkProfile(): Promise<Profile | null> {
  const userId = await workUser()
  if (!userId) return null
  try {
    const profile = await api.get<Profile>("/profile")
    if (profile.id === userId) saveCopy(userId, profile)
    return profile
  } catch (error) {
    const status = (error as { status?: number }).status
    // 0 = sin red; 5xx = el server cayó. Lo demás (401…) es la sesión.
    if (status !== 0 && !(typeof status === "number" && status >= 500)) {
      return null
    }
    return readCopy(userId)
  }
}

function copyFile(userId: string) {
  return path.join(userDir(userId), "profile.json")
}

function saveCopy(userId: string, profile: Profile) {
  try {
    const file = copyFile(userId)
    mkdirSync(path.dirname(file), { recursive: true })
    // Sin las pistas de claves: el modo sin conexión no las necesita.
    writeFileSync(file, JSON.stringify({ ...profile, providers: [] }))
  } catch {
    // Sin copia, sin modo sin conexión: no impide nada más.
  }
}

function readCopy(userId: string): Profile | null {
  const file = copyFile(userId)
  if (!existsSync(file)) return null
  try {
    const profile = JSON.parse(readFileSync(file, "utf8")) as Profile
    return profile.id === userId ? profile : null
  } catch {
    return null
  }
}
