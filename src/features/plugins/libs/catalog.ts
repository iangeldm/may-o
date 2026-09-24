/*
 * Las categorías y los íconos que puede elegir un plugin. Son listas fijas
 * (el manifiesto las valida) para que el marketplace se vea ordenado.
 */

export const CATEGORIES = [
  { id: "productividad", label: "Productividad" },
  { id: "escritura", label: "Escritura" },
  { id: "idiomas", label: "Idiomas" },
  { id: "programacion", label: "Programación" },
  { id: "investigacion", label: "Investigación" },
  { id: "educacion", label: "Educación" },
  { id: "negocios", label: "Negocios" },
  { id: "datos", label: "Datos" }
] as const

/** Nombres de ícono (Lucide) que acepta un manifiesto. */
export const ICON_NAMES = [
  "sparkles",
  "pen",
  "languages",
  "code",
  "search",
  "globe",
  "book",
  "briefcase",
  "graduation-cap",
  "database",
  "calendar",
  "mail",
  "chart",
  "wrench"
] as const

export type IconName = (typeof ICON_NAMES)[number]

/** "programacion" → "Programación". */
export function categoryLabel(id: string): string {
  return CATEGORIES.find((category) => category.id === id)?.label ?? id
}
