import type { Request, Response } from "express"
import { extractText as extractPdfText, getDocumentProxy } from "unpdf"
import { SITE } from "@/config/site"
import type { ProviderCredential } from "@/libs/ai/providers"
import { SAVE_ERROR } from "@/libs/errors/http-error"
import { logger } from "@/libs/logger"
import { chunkText } from "@/libs/projects/chunk-text"
import {
  embedDocuments,
  pickEmbedder,
  toVector
} from "@/libs/projects/embeddings"
import {
  type DocumentKind,
  documentKind,
  storageType
} from "@/libs/projects/file-types"
import { ChatModel } from "@/models/chat.model"
import { ProjectFileModel } from "@/models/project-file.model"
import { ProjectModel } from "@/models/project.model"
import { ProviderKeyModel } from "@/models/provider-key.model"
import { SkillModel } from "@/models/skill.model"
import type { RequestAuth } from "@/types/auth"
import { getAuth } from "@/utils/http"

const {
  nameLength,
  descriptionLength,
  instructionsLength,
  memoryChars,
  filesPerProject,
  fileSizeMb,
  maxTextChars
} = SITE.limits.projects

/** Un fallo al leer un documento con un motivo que se puede mostrar tal cual. */
class ReadError extends Error {}

/*
 * /api/projects: los proyectos de quien llama y lo que se edita en su página
 * (instrucciones, memoria, documentos y skills).
 */
export class ProjectsController {
  /** GET /api/projects — del más reciente al más viejo, con sus cuentas. */
  static async list(req: Request, res: Response) {
    res.json(await ProjectModel.list(getAuth(req)))
  }

  /** GET /api/projects/names — nombre e id (sidebar y "Mover a proyecto"). */
  static async names(req: Request, res: Response) {
    res.json(await ProjectModel.listNames(getAuth(req)))
  }

  /** GET /api/projects/:id — `null` si no existe o es de otra persona. */
  static async show(req: Request, res: Response) {
    res.json(await ProjectModel.findPage(getAuth(req), req.params.id as string))
  }

  /** GET /api/projects/:id/chats */
  static async chats(req: Request, res: Response) {
    res.json(
      await ChatModel.listForProject(getAuth(req), req.params.id as string)
    )
  }

  /** GET /api/projects/:id/files */
  static async files(req: Request, res: Response) {
    res.json(await ProjectFileModel.list(getAuth(req), req.params.id as string))
  }

  /** POST /api/projects — `{ id }` (el cliente abre su página) o `{ error, fields }`. */
  static async create(req: Request, res: Response) {
    const name = req.body.name.trim()
    const description = req.body.description.trim()
    const fields = { name, description }

    if (!name)
      return res.json({ error: "Ponle un nombre al proyecto.", fields })
    if (name.length > nameLength || description.length > descriptionLength) {
      return res.json({
        error: "El nombre o la descripción son demasiado largos.",
        fields
      })
    }

    const id = await ProjectModel.create(getAuth(req), name, description)
    res.json(id ? { id } : { error: SAVE_ERROR, fields })
  }

  /** PATCH /api/projects/:id — guarda solo los campos que trae. */
  static async update(req: Request, res: Response) {
    const changes: {
      name?: string
      description?: string
      instructions?: string
    } = {}
    for (const key of ["name", "description", "instructions"] as const) {
      if (req.body[key] !== undefined) changes[key] = req.body[key].trim()
    }
    const fields = changes as Record<string, string>

    if (changes.name === "") {
      return res.json({ error: "Ponle un nombre al proyecto.", fields })
    }
    if (
      (changes.name ?? "").length > nameLength ||
      (changes.description ?? "").length > descriptionLength
    ) {
      return res.json({
        error: "El nombre o la descripción son demasiado largos.",
        fields
      })
    }
    if ((changes.instructions ?? "").length > instructionsLength) {
      return res.json({
        error: `Las instrucciones pueden tener hasta ${instructionsLength} caracteres.`,
        fields
      })
    }

    const saved = await ProjectModel.update(
      getAuth(req),
      req.params.id as string,
      changes
    )
    res.json(
      saved ? { message: "Guardado.", fields } : { error: SAVE_ERROR, fields }
    )
  }

  /** PATCH /api/projects/:id/memory — editada a mano. Vacía = olvidar todo. */
  static async memory(req: Request, res: Response) {
    const memory = req.body.memory.trim()
    const fields = { memory }
    if (memory.length > memoryChars) {
      return res.json({
        error: `La memoria puede tener hasta ${memoryChars} caracteres.`,
        fields
      })
    }

    const saved = await ProjectModel.updateMemory(
      getAuth(req),
      req.params.id as string,
      memory
    )
    if (!saved) return res.json({ error: SAVE_ERROR, fields })
    res.json({
      message: memory ? "Memoria guardada." : "Memoria borrada.",
      fields
    })
  }

  /** DELETE /api/projects/:id — con sus documentos; sus chats quedan fuera de todo proyecto. */
  static async delete(req: Request, res: Response) {
    const auth = getAuth(req)
    const id = req.params.id as string
    await ProjectFileModel.deleteFolder(auth, id)
    const deleted = await ProjectModel.delete(auth, id)
    res.json(deleted ? {} : { error: "No pudimos borrar el proyecto." })
  }

  /** DELETE /api/projects/files/:fileId — sus trozos se borran en cascada. */
  static async deleteFile(req: Request, res: Response) {
    const auth = getAuth(req)
    const fileId = req.params.fileId as string
    const storagePath = await ProjectFileModel.findStoragePath(auth, fileId)
    if (!storagePath) return res.json({ error: "Ese documento ya no existe." })

    const deleted = await ProjectFileModel.delete(auth, fileId, storagePath)
    res.json(deleted ? {} : { error: "No pudimos borrar el documento." })
  }

  /** GET /api/projects/:id/skills — los ids de sus skills. */
  static async skills(req: Request, res: Response) {
    res.json(
      await SkillModel.projectSkillIds(getAuth(req), req.params.id as string)
    )
  }

  /** PUT /api/projects/:id/skills — reemplaza la lista entera (`{ skillIds }`). */
  static async setSkills(req: Request, res: Response) {
    const { skillIds } = req.body
    const valid =
      Array.isArray(skillIds) &&
      skillIds.every((item) => typeof item === "string" && item.length <= 64)
    if (!valid) return res.json({ error: "La lista de skills no es válida." })

    const saved = await SkillModel.setProjectSkills(
      getAuth(req),
      req.params.id as string,
      skillIds
    )
    res.json(saved ? {} : { error: SAVE_ERROR })
  }

  /**
   * POST /api/projects/:id/files — sube un documento (multipart, campo
   * `file`). Responde en cuanto está en Storage (400 con `{ error }` si no se
   * pudo); la lectura (texto → trozos → embeddings) sigue después.
   */
  static async upload(req: Request, res: Response) {
    const auth = getAuth(req)
    const projectId = req.params.id as string
    const file = req.file
    const fail = (error: string) => res.status(400).json({ error })

    if (!file || file.size === 0) return fail("Elige un archivo.")
    const name = file.originalname
    if (!documentKind(name)) return fail(`“${name}” no es PDF ni texto.`)
    if (file.size > fileSizeMb * 1024 * 1024) {
      return fail(`“${name}” pesa más de ${fileSizeMb} MB.`)
    }
    if (!(await ProjectModel.exists(auth, projectId))) {
      return fail("No encontramos ese proyecto.")
    }
    if ((await ProjectFileModel.count(auth, projectId)) >= filesPerProject) {
      return fail(
        `Un proyecto puede tener hasta ${filesPerProject} documentos.`
      )
    }

    const fileId = crypto.randomUUID()
    const storagePath = `${auth.user.id}/${projectId}/${fileId}-${name.replace(/[^\w.-]/g, "_")}`
    const mime = storageType(name)
    const blob = new Blob([new Uint8Array(file.buffer)], { type: mime })
    if (!(await ProjectFileModel.uploadFile(auth, storagePath, blob, mime))) {
      return fail(`No pudimos subir “${name}”.`)
    }

    const inserted = await ProjectFileModel.insert(auth, {
      id: fileId,
      projectId,
      name,
      mime,
      size: file.size,
      storagePath
    })
    if (!inserted) return fail(SAVE_ERROR)

    // La lectura sigue después de responder (en Next era `after`).
    const credentials = await ProviderKeyModel.list(auth)
    void readDocument(auth, {
      projectId,
      fileId,
      fileName: name,
      storagePath,
      credentials
    })
    res.json({})
  }
}

/** Lee un documento subido y termina en `ready` (con sus trozos) o en `error`. */
async function readDocument(
  auth: RequestAuth,
  input: {
    projectId: string
    fileId: string
    fileName: string
    storagePath: string
    credentials: ProviderCredential[]
  }
): Promise<void> {
  try {
    const kind = documentKind(input.fileName)
    if (!kind) throw new ReadError("Este tipo de archivo no se puede leer.")

    const file = await ProjectFileModel.download(auth, input.storagePath)
    if (!file) throw new ReadError("No pudimos abrir el archivo.")

    const text = (await readText(file, kind)).slice(0, maxTextChars)
    const chunks = chunkText(text)
    if (chunks.length === 0) {
      throw new ReadError(
        "No encontramos texto. Si es un PDF escaneado, pásalo primero por OCR."
      )
    }

    const embedder = pickEmbedder(input.credentials)
    const vectors = embedder
      ? await embedDocuments(embedder, chunks).catch(() => null)
      : null

    const saved = await ProjectFileModel.insertChunks(
      auth,
      input.projectId,
      input.fileId,
      chunks.map((content, position) => ({
        position,
        content,
        embedding: vectors ? toVector(vectors[position]) : null,
        embeddingModel: vectors && embedder ? embedder.id : null
      }))
    )
    if (!saved) throw new ReadError("No pudimos guardar el documento.")

    await ProjectFileModel.markReady(auth, input.fileId, chunks.length)
  } catch (error) {
    if (!(error instanceof ReadError)) {
      logger.error({ err: error, fileId: input.fileId }, "Falló un documento")
    }
    const message =
      error instanceof ReadError
        ? error.message
        : "No pudimos leer el documento."
    await ProjectFileModel.markError(auth, input.fileId, message).catch(
      () => undefined
    )
  }
}

async function readText(file: Blob, kind: DocumentKind): Promise<string> {
  try {
    if (kind === "text") return await file.text()
    const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()))
    const { text } = await extractPdfText(pdf, { mergePages: true })
    return text
  } catch {
    throw new ReadError(
      "No pudimos sacar el texto. ¿El PDF está protegido o dañado?"
    )
  }
}
