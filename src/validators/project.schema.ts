import { z } from "zod"
import { uuid } from "./common.schema"

export const ProjectParams = z.object({
  id: uuid
})

export type ProjectParams = z.infer<typeof ProjectParams>
