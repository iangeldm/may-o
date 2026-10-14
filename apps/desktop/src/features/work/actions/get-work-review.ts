"use server"

import { listChanges } from "../libs/git-review"
import { reviewFolder } from "../libs/review-folder"
import type { ReviewList } from "../types"

/** Los archivos con cambios sin commit del proyecto (`null`: sin git). */
export async function getWorkReview(
  projectId: string
): Promise<ReviewList | null> {
  const folder = await reviewFolder(projectId)
  return folder ? listChanges(folder).catch(() => null) : null
}
