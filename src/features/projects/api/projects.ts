import { Platform } from "react-native"
import { SITE } from "@/config/site"
import { apiUrl, authHeaders } from "@/libs/api"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"
import { documentKind } from "../libs/file-types"
import type {
  Project,
  ProjectChat,
  ProjectFile,
  ProjectFileStatus,
  ProjectSummary
} from "../types"

/*
 * Las acciones de proyectos de la web (may-o/src/features/projects/actions),
 * mismas consultas y mensajes. Subir un documento va a la web: allí se lee y
 * se parte en trozos con embeddings.
 */

const { nameLength, descriptionLength, instructionsLength, memoryChars } =
  SITE.limits.projects

/** Los proyectos del usuario, del más reciente al más viejo, con sus cuentas. */
export async function getProjects(): Promise<ProjectSummary[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("projects")
    .select(
      "id, name, description, updated_at, chats(count), project_files(count)"
    )
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    chatCount: row.chats[0]?.count ?? 0,
    fileCount: row.project_files[0]?.count ?? 0,
    updatedAt: row.updated_at
  }))
}

/** Un proyecto del usuario, o `null` si no existe o es de otra persona. */
export async function getProject(id: string): Promise<Project | null> {
  const { supabase, user } = await getSession()
  if (!user) return null

  const { data } = await supabase
    .from("projects")
    .select(
      "id, name, description, instructions, memory, memory_updated_at, updated_at"
    )
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle()
  if (!data) return null

  return {
    id: data.id,
    name: data.name,
    description: data.description,
    instructions: data.instructions,
    memory: data.memory,
    memoryUpdatedAt: data.memory_updated_at,
    updatedAt: data.updated_at
  }
}

export async function getProjectChats(
  projectId: string
): Promise<ProjectChat[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("chats")
    .select("id, title, updated_at")
    .eq("project_id", projectId)
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })

  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    updatedAt: row.updated_at
  }))
}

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

/** Crea un proyecto. Devuelve su id para abrir su página. */
export async function createProject(input: {
  name: string
  description: string
}): Promise<ActionResult & { id?: string }> {
  const name = input.name.trim()
  const description = input.description.trim()
  const fields = { name, description }

  if (!name) return { error: "Ponle un nombre al proyecto.", fields }
  if (name.length > nameLength || description.length > descriptionLength) {
    return { error: "El nombre o la descripción son demasiado largos.", fields }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION, fields }

  const { data, error } = await supabase
    .from("projects")
    .insert({ name, description })
    .select("id")
    .single()
  if (error) return { error: SAVE_ERROR, fields }
  return { id: data.id }
}

/** Guarda solo los campos que trae (nombre, descripción o instrucciones). */
export async function updateProject(
  projectId: string,
  input: { name?: string; description?: string; instructions?: string }
): Promise<ActionResult> {
  const changes: typeof input = {}
  for (const key of ["name", "description", "instructions"] as const) {
    if (input[key] !== undefined) changes[key] = input[key].trim()
  }
  const fields = changes as Record<string, string>

  if (changes.name === "") {
    return { error: "Ponle un nombre al proyecto.", fields }
  }
  if (
    tooLong(changes.name, nameLength) ||
    tooLong(changes.description, descriptionLength)
  ) {
    return { error: "El nombre o la descripción son demasiado largos.", fields }
  }
  if (tooLong(changes.instructions, instructionsLength)) {
    return {
      error: `Las instrucciones pueden tener hasta ${instructionsLength} caracteres.`,
      fields
    }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION, fields }

  const { error } = await supabase
    .from("projects")
    .update({ ...changes, updated_at: new Date().toISOString() })
    .eq("id", projectId)
    .eq("user_id", user.id)
  if (error) return { error: SAVE_ERROR, fields }
  return { message: "Guardado.", fields }
}

/** Guarda la memoria editada a mano. Vacía = olvidar todo. */
export async function updateProjectMemory(
  projectId: string,
  raw: string
): Promise<ActionResult> {
  const memory = raw.trim()
  const fields = { memory }

  if (memory.length > memoryChars) {
    return {
      error: `La memoria puede tener hasta ${memoryChars} caracteres.`,
      fields
    }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION, fields }

  const { error } = await supabase
    .from("projects")
    .update({ memory, memory_updated_at: new Date().toISOString() })
    .eq("id", projectId)
    .eq("user_id", user.id)
  if (error) return { error: SAVE_ERROR, fields }
  return { message: memory ? "Memoria guardada." : "Memoria borrada.", fields }
}

/** Borra un proyecto con sus documentos; sus conversaciones quedan fuera. */
export async function deleteProject(projectId: string): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const bucket = supabase.storage.from(SITE.storage.projectFilesBucket)
  const folder = `${user.id}/${projectId}`
  const { data: files } = await bucket.list(folder)
  if (files?.length) {
    await bucket.remove(files.map((file) => `${folder}/${file.name}`))
  }

  const { error } = await supabase
    .from("projects")
    .delete()
    .eq("id", projectId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos borrar el proyecto." }
  return {}
}

/** Borra un documento del proyecto (sus trozos se borran en cascada). */
export async function deleteProjectFile(fileId: string): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { data: file } = await supabase
    .from("project_files")
    .select("storage_path")
    .eq("id", fileId)
    .eq("user_id", user.id)
    .maybeSingle()
  if (!file) return { error: "Ese documento ya no existe." }

  await supabase.storage
    .from(SITE.storage.projectFilesBucket)
    .remove([file.storage_path])

  const { error } = await supabase
    .from("project_files")
    .delete()
    .eq("id", fileId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos borrar el documento." }
  return {}
}

/** Un documento elegido en el equipo: su dirección local (o el `File` en la web). */
export interface LocalDocument {
  uri: string
  name: string
  mimeType: string
  size: number
  file?: File
}

/**
 * Sube un documento a la web (`/api/projects/<id>/files`), que lo guarda y lo
 * lee después de responder. Los mismos avisos que la web antes de enviarlo.
 */
export async function uploadProjectFile(
  projectId: string,
  document: LocalDocument
): Promise<ActionResult> {
  const { fileSizeMb } = SITE.limits.projects
  if (!documentKind(document.name)) {
    return { error: `“${document.name}” no es PDF ni texto.` }
  }
  if (document.size > fileSizeMb * 1024 * 1024) {
    return { error: `“${document.name}” pesa más de ${fileSizeMb} MB.` }
  }

  const formData = new FormData()
  if (Platform.OS === "web" && document.file) {
    formData.append("file", document.file, document.name)
  } else {
    // React Native sube el archivo desde su dirección local.
    formData.append("file", {
      uri: document.uri,
      name: document.name,
      type: document.mimeType
    } as unknown as Blob)
  }

  try {
    // El `fetch` de React Native (el de Expo no manda archivos locales).
    const response = await fetch(apiUrl(`/api/projects/${projectId}/files`), {
      method: "POST",
      headers: await authHeaders(),
      body: formData
    })
    const result = (await response.json().catch(() => ({}))) as ActionResult
    if (!response.ok && !result.error) {
      return { error: `No pudimos subir “${document.name}”.` }
    }
    return result
  } catch {
    return { error: `No pudimos subir “${document.name}”.` }
  }
}

/** Un campo que no vino no cuenta como largo. */
function tooLong(value: string | undefined, max: number): boolean {
  return (value ?? "").length > max
}
