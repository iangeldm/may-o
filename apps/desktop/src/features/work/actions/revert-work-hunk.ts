"use server"

import { revertHunk } from "../libs/git-review"
import { reviewFolder } from "../libs/review-folder"

/** Deshace un bloque de un archivo (el que vio la persona, por su id). */
export async function revertWorkHunk(
  projectId: string,
  file: string,
  hunkId: string
): Promise<{ error?: string }> {
  const folder = await reviewFolder(projectId)
  if (!folder) return { error: "No encontramos el proyecto." }
  return revertHunk(folder, file, hunkId).then(
    () => ({}),
    (error: unknown) => ({
      error: error instanceof Error ? error.message : "No se pudo revertir."
    })
  )
}
