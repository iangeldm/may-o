import { Router } from "express"
import multer from "multer"
import { SITE } from "@/config/site"
import { projectFilesController } from "@/controllers/project-files.controller"
import { validate } from "@/middlewares/validate.middleware"
import { ProjectParams } from "@/validators/project.schema"

// En memoria y con tope: el archivo pasa directo a Storage, nunca al disco.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: SITE.limits.projects.fileSizeMb * 1024 * 1024,
    files: 1
  }
})

export const projectsRoutes = Router()

projectsRoutes.post(
  "/:id/files",
  validate({ params: ProjectParams }),
  upload.single("file"),
  projectFilesController.upload
)
