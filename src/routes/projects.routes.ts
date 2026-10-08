import { Router } from "express"
import multer from "multer"
import { SITE } from "@/config/site"
import { ProjectsController } from "@/controllers/projects.controller"
import { validate } from "@/middlewares/validate.middleware"
import {
  CreateProjectBody,
  ProjectFileParams,
  ProjectMemoryBody,
  ProjectParams,
  ProjectSkillsBody,
  UpdateProjectBody
} from "@/validators/project.schema"

// En memoria y con tope: el archivo pasa directo a Storage, nunca al disco.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: SITE.limits.projects.fileSizeMb * 1024 * 1024,
    files: 1
  }
})

/** /api/projects: los proyectos de quien llama y lo que cuelga de ellos. */
export const projectsRoutes = Router()

const byId = validate({ params: ProjectParams })

projectsRoutes.get("/", ProjectsController.list)
projectsRoutes.post(
  "/",
  validate({ body: CreateProjectBody }),
  ProjectsController.create
)
projectsRoutes.get("/names", ProjectsController.names)
projectsRoutes.delete(
  "/files/:fileId",
  validate({ params: ProjectFileParams }),
  ProjectsController.deleteFile
)

projectsRoutes.get("/:id", byId, ProjectsController.show)
projectsRoutes.patch(
  "/:id",
  validate({ params: ProjectParams, body: UpdateProjectBody }),
  ProjectsController.update
)
projectsRoutes.delete("/:id", byId, ProjectsController.delete)
projectsRoutes.patch(
  "/:id/memory",
  validate({ params: ProjectParams, body: ProjectMemoryBody }),
  ProjectsController.memory
)
projectsRoutes.get("/:id/chats", byId, ProjectsController.chats)
projectsRoutes.get("/:id/files", byId, ProjectsController.files)
projectsRoutes.post(
  "/:id/files",
  byId,
  upload.single("file"),
  ProjectsController.upload
)
projectsRoutes.get("/:id/skills", byId, ProjectsController.skills)
projectsRoutes.put(
  "/:id/skills",
  validate({ params: ProjectParams, body: ProjectSkillsBody }),
  ProjectsController.setSkills
)
