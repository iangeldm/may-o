"use server"

import { revertFile } from "../libs/git-review"
import { reviewFolder } from "../libs/review-folder"

/** Deja el archivo como en el último commit (uno nuevo va a la Papelera). */
export async function revertWorkFile(
  projectId: string,
  file: string
): Promise<{ error?: string }> {
  const folder = await reviewFolder(projectId)
  if (!folder) return { error: "No encontramos el proyecto." }
  return revertFile(folder, file).then(
    () => ({}),
    (error: unknown) => ({
      error: error instanceof Error ? error.message : "No se pudo revertir."
    })
  )
}
