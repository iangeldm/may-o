"use server"

import { listTree } from "../libs/git-review"
import { reviewFolder } from "../libs/review-folder"
import type { TreeEntry } from "../types"

/** Un nivel del árbol del proyecto (`dir` relativo; "" = la raíz). */
export async function getWorkTree(
  projectId: string,
  dir: string
): Promise<TreeEntry[]> {
  const folder = await reviewFolder(projectId)
  return folder ? listTree(folder, dir).catch(() => []) : []
}
