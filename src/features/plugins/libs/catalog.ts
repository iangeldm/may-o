// Copiado de may-o/src/features/plugins/libs/catalog.ts (scripts/sync-shared.mjs). No editar aquí.
/*
 * Las categorías y los íconos que puede elegir un plugin. Son listas fijas
 * (el manifiesto las valida) para que el marketplace se vea ordenado.
 */

export const CATEGORIES = [
  { id: "productividad", label: "Productividad" },
  { id: "marketing", label: "Marketing" },
  { id: "ventas", label: "Ventas" },
  { id: "finanzas", label: "Finanzas" },
  { id: "operaciones", label: "Operaciones" },
  { id: "legal", label: "Legal" },
  { id: "diseno", label: "Diseño" },
  { id: "programacion", label: "Ingeniería" },
  { id: "educacion", label: "Aprender" },
  { id: "documentos", label: "Documentos" },
  { id: "escritura", label: "Escritura" },
  { id: "idiomas", label: "Idiomas" },
  { id: "investigacion", label: "Investigación" },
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
  "wrench",
  "megaphone",
  "wallet",
  "palette",
  "target",
  "workflow",
  "scale",
  "file-text"
] as const

export type IconName = (typeof ICON_NAMES)[number]

/** "programacion" → "Ingeniería": el nombre que se ve de una categoría. */
export function categoryLabel(id: string): string {
  return CATEGORIES.find((category) => category.id === id)?.label ?? id
}
