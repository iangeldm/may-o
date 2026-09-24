"use server"

import { getSession } from "@/libs/supabase/session"
import type { ProjectFile, ProjectFileStatus } from "../types"

/** Los documentos de un proyecto, en el orden en que se subieron. */
export async function getProjectFiles(
  projectId: string
): Promise<ProjectFile[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("project_files")
    .select("id, name, size, status, error, chunk_count, created_at")
    .eq("project_id", projectId)
    .eq("user_id", user.id)
    .order("created_at")

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    size: row.size,
    status: row.status as ProjectFileStatus,
    error: row.error,
    chunkCount: row.chunk_count,
    createdAt: row.created_at
  }))
}
