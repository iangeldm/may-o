import { z } from "zod"
import { checkbox, formText } from "./common.schema"

/*
 * Los formularios de Configuración. Llegan como el formulario de la web
 * (texto; un checkbox marcado = "on") o en JSON; las reglas con mensaje propio
 * las revisa el controller.
 */

export const NameBody = z.object({ fullName: formText })

export const UsernameBody = z.object({ username: formText })

export const PreferencesBody = z.object({
  systemPrompt: formText,
  nickname: formText,
  occupation: formText,
  about: formText,
  defaultModel: formText,
  defaultEffort: formText
})

export const MemoryBody = z.object({
  memory: formText,
  enabled: checkbox,
  /** `intent=clear` en el formulario: borrar la memoria. */
  intent: z.string().optional()
})

export const HiddenModelsBody = z.object({ hidden: z.unknown() })

export const ModelFilterBody = z.object({ inBattle: checkbox })

export const ModelVisibilityBody = z.object({ showPaidModels: checkbox })

export const ProviderParams = z.object({ provider: z.string().max(40) })

export const ProviderKeyBody = z.object({ apiKey: formText, baseUrl: formText })

export const SpendLimitBody = z.object({ scope: formText, amount: formText })

export const ScopeParams = z.object({ scope: z.string().max(40) })

export const UsageBody = z.object({
  model: z.string().min(1).max(200),
  usage: z
    .looseObject({
      inputTokens: z.number().nonnegative().optional(),
      outputTokens: z.number().nonnegative().optional()
    })
    .optional(),
  cost: z.number().nonnegative().nullish()
})

export const RoutineBody = z.object({ routine: z.unknown() })
