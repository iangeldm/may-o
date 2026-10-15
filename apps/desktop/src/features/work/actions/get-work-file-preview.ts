"use server"

import { previewFile } from "../libs/git-review"
import { reviewFolder } from "../libs/review-folder"
import type { WorkPlace } from "../types"

/** Un archivo del proyecto para verlo en el panel (solo lectura). */
export async function getWorkFilePreview(
  place: WorkPlace,
  file: string
): Promise<{ path: string; text: string | null; reason: string | null }> {
  const folder = await reviewFolder(place)
  if (!folder)
    return { path: file, text: null, reason: "No encontramos el proyecto." }
  return previewFile(folder, file).catch((error: unknown) => ({
    path: file,
    text: null,
    reason: error instanceof Error ? error.message : "No se pudo leer."
  }))
}
