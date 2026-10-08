import { z } from "zod"

/*
 * Piezas que se repiten en varios validadores. Los mensajes son los que verá
 * la persona si algo llega mal, en español.
 */

/** "<proveedor>:<modelo>", p. ej. "openai:gpt-5" u "openrouter:google/gemma-4:free". */
export const modelId = z
  .string("Elige un modelo.")
  .trim()
  .min(1, "Elige un modelo.")
  .max(200, "El nombre del modelo es demasiado largo.")

/** Ids de conversaciones y mensajes (los crean los clientes). */
export const clientId = z
  .string()
  .trim()
  .min(1, "Falta el id.")
  .max(100, "El id es demasiado largo.")

/** Ids de filas de la base de datos (proyectos, skills). */
export const uuid = z.uuid("El id no es válido.")

/** Un campo de texto de un formulario (falta = vacío). */
export const formText = z.string().default("")

/** Un checkbox: marcado llega como "on" (formulario) o `true` (JSON). */
export const checkbox = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((value) => value === true || value === "on")

/** Parámetro `:id` de una ruta con id de la base de datos. */
export const IdParams = z.object({ id: uuid })

/** Parámetro `:id` de una conversación (lo crea el cliente). */
export const ChatParams = z.object({ id: clientId })
