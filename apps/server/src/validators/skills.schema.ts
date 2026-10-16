import { z } from "zod"

/* Skills Hub: de dónde bajar una skill y qué instalar de lo revisado. */

/** dueño/repo, dueño/repo/ruta, dueño/repo@rama o una URL. */
const source = z
  .string("Escribe dueño/repo/ruta o una URL.")
  .trim()
  .min(1, "Escribe dueño/repo/ruta o una URL.")
  .max(500, "La fuente es demasiado larga.")

export const HubSourceBody = z.object({ source })

export const HubInstallBody = z.object({
  source,
  /** El commit que se revisó (las de GitHub). */
  commit: z
    .string()
    .regex(/^[0-9a-f]{40}$/, "El commit no es válido.")
    .optional(),
  /** La huella de lo revisado: si cambió, no se instala. */
  digest: z.string().regex(/^[0-9a-f]{64}$/, "La revisión no es válida."),
  /** La persona aceptó una con «precaución». */
  accept: z.boolean().default(false)
})
