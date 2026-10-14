import { Platform } from "react-native"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api"
import type { ActionResult } from "@/types/action-result"
import { documentKind } from "../libs/file-types"
import type {
  Project,
  ProjectChat,
  ProjectFile,
  ProjectSummary
} from "../types"

/*
 * Los proyectos: las mismas rutas de May-O Server que usan la web y el
 * escritorio (/api/projects), con los mismos mensajes. El servidor lee cada
 * documento y lo parte en trozos con embeddings.
 */

/** Los proyectos del usuario, del más reciente al más viejo, con sus cuentas. */
export async function getProjects(): Promise<ProjectSummary[]> {
  return api.get<ProjectSummary[]>("/projects").catch(() => [])
}

/** Un proyecto del usuario, o `null` si no existe o es de otra persona. */
export async function getProject(id: string): Promise<Project | null> {
  return api.get<Project | null>(`/projects/${id}`).catch(() => null)
}

export async function getProjectChats(
  projectId: string
): Promise<ProjectChat[]> {
  return api.get<ProjectChat[]>(`/projects/${projectId}/chats`).catch(() => [])
}

export async function getProjectFiles(
  projectId: string
): Promise<ProjectFile[]> {
  return api.get<ProjectFile[]>(`/projects/${projectId}/files`).catch(() => [])
}

/** Crea un proyecto. Devuelve su id para abrir su página. */
export async function createProject(input: {
  name: string
  description: string
}): Promise<ActionResult & { id?: string }> {
  return api
    .post<ActionResult & { id?: string }>("/projects", input)
    .catch(apiError)
}

/** Guarda solo los campos que trae (nombre, descripción o instrucciones). */
export async function updateProject(
  projectId: string,
  input: { name?: string; description?: string; instructions?: string }
): Promise<ActionResult> {
  return api
    .patch<ActionResult>(`/projects/${projectId}`, input)
    .catch(apiError)
}

/** Guarda la memoria editada a mano. Vacía = olvidar todo. */
export async function updateProjectMemory(
  projectId: string,
  memory: string
): Promise<ActionResult> {
  return api
    .patch<ActionResult>(`/projects/${projectId}/memory`, { memory })
    .catch(apiError)
}

/** Borra un proyecto con sus documentos; sus conversaciones quedan fuera. */
export async function deleteProject(projectId: string): Promise<ActionResult> {
  return api.delete<ActionResult>(`/projects/${projectId}`).catch(apiError)
}

/** Borra un documento del proyecto (sus trozos se borran en cascada). */
export async function deleteProjectFile(fileId: string): Promise<ActionResult> {
  return api.delete<ActionResult>(`/projects/files/${fileId}`).catch(apiError)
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
 * Sube un documento a May-O Server (`/api/projects/<id>/files`), que lo guarda
 * y lo lee después de responder. Los mismos avisos antes de enviarlo.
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

  // `api` usa el `fetch` de React Native (el de Expo no manda archivos locales).
  return api
    .post<ActionResult>(`/projects/${projectId}/files`, formData)
    .catch(apiError)
}
