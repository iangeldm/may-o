"use server"

import { listChanges } from "../libs/git-review"
import { reviewFolder } from "../libs/review-folder"
import type { ReviewList, WorkPlace } from "../types"

/** Los archivos con cambios sin commit del proyecto (`null`: sin git). */
export async function getWorkReview(
  place: WorkPlace
): Promise<ReviewList | null> {
  const folder = await reviewFolder(place)
  return folder ? listChanges(folder).catch(() => null) : null
}
