"use server"

import path from "node:path"
import { z } from "zod"
import { SITE } from "@/config/site"
import { NO_SESSION } from "@/libs/session"
import { getProject, updateProject } from "../libs/local-store"
import { checkProjectFolder } from "../libs/project-folder"
import { workUser } from "../libs/work-user"
import type { WorkProject } from "../types"

const folderSchema = z.string().trim().min(3).max(1000)

/**
 * Otra carpeta para un proyecto: el agente trabaja ahí desde el próximo
 * mensaje. Si el nombre era el de la carpeta vieja, toma el de la nueva.
 */
export async function changeWorkProjectFolder(
  id: string,
  value: string
): Promise<{ project?: WorkProject; error?: string }> {
  const parsed = folderSchema.safeParse(value)
  if (!parsed.success) return { error: "Elige una carpeta." }
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }

  const current = await getProject(userId, id)
  if (!current) return { error: "No encontramos ese proyecto." }
  const checked = await checkProjectFolder(parsed.data)
  if (checked.error !== undefined) return { error: checked.error }
  const { folder } = checked

  const name =
    current.name === path.win32.basename(current.folder)
      ? path.win32.basename(folder).slice(0, SITE.ai.work.projectNameLength) ||
        current.name
      : current.name
  const done = await updateProject(userId, id, { folder, name })
  if (!done) return { error: "No encontramos ese proyecto." }
  return { project: { ...current, folder, name } }
}
