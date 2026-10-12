import { stat } from "node:fs/promises"
import path from "node:path"
import "server-only"
import { isBlocked } from "@/agent/permissions/path-policy"

/** La carpeta de un proyecto: absoluta, existente y que no sea del sistema. */
export async function checkProjectFolder(
  raw: string
): Promise<{ folder: string; error?: undefined } | { error: string }> {
  // Las rutas de este equipo: Windows (C:\…) o macOS/Linux (/Users/…).
  const folder = path.normalize(raw)
  if (!path.isAbsolute(folder)) return { error: "Elige una carpeta." }
  const systemRoot = process.env.SystemRoot ?? "C:\\Windows"
  if (isBlocked(folder, { systemRoot })) {
    return { error: "Esa carpeta es del sistema: elige una tuya." }
  }
  const isFolder = await stat(folder)
    .then((info) => info.isDirectory())
    .catch(() => false)
  if (!isFolder) return { error: "Esa carpeta no existe." }
  return { folder }
}
