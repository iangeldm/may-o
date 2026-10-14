"use server"

import { diffFile } from "../libs/git-review"
import { reviewFolder } from "../libs/review-folder"
import type { ReviewDiff } from "../types"

/** El diff de un archivo cambiado, por bloques. */
export async function getWorkFileDiff(
  projectId: string,
  file: string
): Promise<ReviewDiff | { error: string }> {
  const folder = await reviewFolder(projectId)
  if (!folder) return { error: "No encontramos el proyecto." }
  return diffFile(folder, file).catch((error: unknown) => ({
    error: error instanceof Error ? error.message : "No se pudo leer el diff."
  }))
}
