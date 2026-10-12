import type { Skill } from "./local-skills"
import correo from "./official/correo-y-agenda.md"
import dictar from "./official/dictar.md"
import estudiar from "./official/estudiar.md"
import fotos from "./official/fotos-y-documentos.md"
import investigar from "./official/investigar.md"
import mantenimiento from "./official/mantenimiento-pc.md"
import ordenar from "./official/ordenar-carpetas.md"
import queEstaba from "./official/que-estaba-haciendo.md"

/*
 * Las plantillas que vienen con May-O para personas no técnicas (plan §12.3):
 * cada una es un procedimiento con su verificación.
 */

const SOURCES = [
  ordenar,
  fotos,
  correo,
  investigar,
  estudiar,
  dictar,
  queEstaba,
  mantenimiento
]

export const OFFICIAL_SKILLS: Skill[] = SOURCES.map((text) => {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  const front = match?.[1] ?? ""
  const field = (name: string) =>
    front.match(new RegExp(`^${name}:\\s*(.+)$`, "m"))?.[1].trim() ?? ""
  return {
    name: field("name"),
    description: field("description"),
    body: (match?.[2] ?? text).trim(),
    source: "official" as const
  }
})
