"use server"

import { listTree } from "../libs/git-review"
import { reviewFolder } from "../libs/review-folder"
import type { TreeEntry, WorkPlace } from "../types"

/** Un nivel del árbol del proyecto (`dir` relativo; "" = la raíz). */
export async function getWorkTree(
  place: WorkPlace,
  dir: string
): Promise<TreeEntry[]> {
  const folder = await reviewFolder(place)
  return folder ? listTree(folder, dir).catch(() => []) : []
}
