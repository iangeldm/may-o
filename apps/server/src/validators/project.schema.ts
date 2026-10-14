import { z } from "zod"
import { formText, uuid } from "./common.schema"

export const ProjectParams = z.object({
  id: uuid
})

export const ProjectFileParams = z.object({ fileId: uuid })

export const CreateProjectBody = z.object({
  name: formText,
  description: formText
})

/** Solo los campos que trae el formulario (los que faltan no cambian). */
export const UpdateProjectBody = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  instructions: z.string().optional()
})

export const ProjectMemoryBody = z.object({ memory: formText })

/** La lista se revisa en el controller (mensaje propio). */
export const ProjectSkillsBody = z.object({ skillIds: z.unknown() })

export type ProjectParams = z.infer<typeof ProjectParams>
export type UpdateProjectBody = z.infer<typeof UpdateProjectBody>
