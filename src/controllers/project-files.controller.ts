import type { Request, Response } from "express"
import { ProjectFileService } from "@/services/project-file.service"
import type { ProjectParams } from "@/validators/project.schema"
import { BaseController } from "./base.controller"

class ProjectFilesController extends BaseController {
  /**
   * POST /api/projects/:id/files — sube un documento (multipart, campo
   * `file`). Responde un `ActionResult`, como la web: 400 si trae `error`.
   */
  upload = async (req: Request, res: Response) => {
    const { id } = req.params as ProjectParams
    if (!req.file) return this.json(res, { error: "Elige un archivo." }, 400)

    const result = await new ProjectFileService(this.auth(req)).upload(id, {
      name: req.file.originalname,
      size: req.file.size,
      buffer: req.file.buffer
    })
    this.json(res, result, result.error ? 400 : 200)
  }
}

export const projectFilesController = new ProjectFilesController()
