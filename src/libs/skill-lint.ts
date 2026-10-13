// Copiado de may-o/src/libs/skill-lint.ts (scripts/sync-shared.mjs). No editar aquí.
/*
 * Revisa que una skill siga el formato v2 (docs/skills.md): una descripción
 * que diga cuándo usarla, las secciones que el modelo necesita para seguirla
 * y archivos de apoyo citados en el cuerpo. Devuelve avisos, no errores: el
 * editor los muestra y los tests de las skills oficiales los exigen vacíos.
 * Sin dependencias para poder copiarlo tal cual (may-o-server, may-o, may-o-app).
 */

export interface LintSkill {
  name: string
  description: string
  /** El cuerpo (SKILL.md sin frontmatter, o `instructions`). */
  body: string
  /** Rutas de los archivos de apoyo ("references/checklist.md"). */
  files?: string[]
}

/** Carpetas y extensiones permitidas para los archivos de apoyo. */
export const SKILL_FILE_PATTERN =
  /^(references|templates|examples)\/[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*)?\.(md|txt|csv|json|yaml)$/

const SECTIONS: [RegExp, string][] = [
  [/^##\s+(proceso|pasos|método|metodo)\b/im, "## Proceso"],
  [/^##\s+(formato de salida|salida|entrega)\b/im, "## Formato de salida"],
  [/^##\s+reglas\b/im, "## Reglas"]
]
const WHEN = /\b(cuando|cuándo|úsala|usala|para\s+(pedir|cuando))\b/i
const FILE_MENTION =
  /\b(references|templates|examples)\/[a-z0-9][a-z0-9._/-]*\.(md|txt|csv|json|yaml)\b/g

export function lintSkill(skill: LintSkill): string[] {
  const warnings: string[] = []
  const files = skill.files ?? []

  if (!skill.description.trim()) {
    warnings.push(
      "Falta la descripción: es lo único que el modelo ve para elegirla."
    )
  } else if (!WHEN.test(skill.description)) {
    warnings.push(
      "La descripción no dice cuándo usarla (por ejemplo «Úsala cuando…»)."
    )
  }

  for (const [pattern, title] of SECTIONS) {
    if (!pattern.test(skill.body)) warnings.push(`Falta la sección «${title}».`)
  }

  for (const file of files) {
    if (!SKILL_FILE_PATTERN.test(file)) {
      warnings.push(
        `«${file}» no es una ruta válida (references/, templates/ o examples/ y .md, .txt, .csv, .json o .yaml).`
      )
    } else if (!skill.body.includes(file)) {
      warnings.push(
        `«${file}» no aparece en el cuerpo: di en «## Recursos» cuándo leerlo.`
      )
    }
  }

  const mentioned = new Set(skill.body.match(FILE_MENTION) ?? [])
  for (const file of mentioned) {
    if (!files.includes(file)) {
      warnings.push(`El cuerpo cita «${file}», pero ese archivo no existe.`)
    }
  }

  return warnings
}
