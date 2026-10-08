import { z } from "zod"
import { SITE } from "@/config/site"
import { modelId } from "./common.schema"

const { promptMaxLength, instructionsMaxLength } = SITE.limits.battle

export const BattleBody = z.object({
  model: modelId,
  prompt: z
    .string("Escribe un prompt.")
    .trim()
    .min(1, "Escribe un prompt.")
    .max(promptMaxLength, "Escribe un prompt más corto."),
  webMode: z.boolean().optional(),
  instructions: z
    .string()
    .max(instructionsMaxLength, "Las instrucciones son demasiado largas.")
    .optional()
})

export type BattleBody = z.infer<typeof BattleBody>
