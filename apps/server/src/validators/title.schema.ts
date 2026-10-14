import { z } from "zod"
import { clientId, modelId } from "./common.schema"

export const TitleBody = z.object({
  chatId: clientId,
  /** El modelo que respondió: el mismo escribe el título. */
  model: modelId
})

export type TitleBody = z.infer<typeof TitleBody>
