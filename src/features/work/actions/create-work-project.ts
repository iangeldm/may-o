"use server"

import path from "node:path"
import { z } from "zod"
import { SITE } from "@/config/site"
import { NO_SESSION } from "@/libs/session"
import { createProject } from "../libs/local-store"
import { checkProjectFolder } from "../libs/project-folder"
import { workUser } from "../libs/work-user"
import type { WorkProject } from "../types"

const schema = z.object({
  folder: z.string().trim().min(3).max(1000),
  name: z.string().trim().max(SITE.ai.work.projectNameLength).optional()
})

/** Un proyecto de Work: una carpeta de este equipo (el nombre, por defecto, el suyo). */
export async function createWorkProject(
  input: z.input<typeof schema>
): Promise<{ project?: WorkProject; error?: string }> {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { error: "Elige una carpeta." }
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }

  const checked = await checkProjectFolder(parsed.data.folder)
  if (checked.error !== undefined) return { error: checked.error }
  const { folder } = checked

  const name = parsed.data.name || path.win32.basename(folder) || folder
  const project = await createProject(userId, { name, folder })
  if (!project) return { error: "Llegaste al tope de proyectos." }
  return { project }
}
