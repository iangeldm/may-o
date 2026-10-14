"use server"

import { previewFile } from "../libs/git-review"
import { reviewFolder } from "../libs/review-folder"

/** Un archivo del proyecto para verlo en el panel (solo lectura). */
export async function getWorkFilePreview(
  projectId: string,
  file: string
): Promise<{ path: string; text: string | null; reason: string | null }> {
  const folder = await reviewFolder(projectId)
  if (!folder)
    return { path: file, text: null, reason: "No encontramos el proyecto." }
  return previewFile(folder, file).catch((error: unknown) => ({
    path: file,
    text: null,
    reason: error instanceof Error ? error.message : "No se pudo leer."
  }))
}
