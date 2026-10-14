import { z } from "zod"

// El texto más largo que se acepta (el servicio lee hasta `SITE.voice.maxSpeechChars`).
const MAX_TEXT = 20_000

export const SpeechBody = z.object({
  /**
   * "<proveedor>:<voz>". El id de la voz va en la URL del proveedor: solo
   * letras, números, _ y -.
   */
  voice: z
    .string("Falta la voz o el texto.")
    .regex(/^(openai|elevenlabs):[A-Za-z0-9_-]+$/, "Falta la voz o el texto."),
  text: z
    .string("Falta la voz o el texto.")
    .trim()
    .min(1, "Falta la voz o el texto.")
    .max(MAX_TEXT, "El texto es demasiado largo.")
})

export type SpeechBody = z.infer<typeof SpeechBody>
