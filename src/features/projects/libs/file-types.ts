/*
 * Los documentos que acepta un proyecto. Se reconocen por la extensión (el
 * navegador no siempre manda el tipo de un .md o un .csv). Lo usan el
 * selector de archivos y la action que los sube.
 */

const TEXT_EXTENSIONS = [
  "txt",
  "md",
  "markdown",
  "csv",
  "json",
  "html",
  "css",
  "js",
  "jsx",
  "ts",
  "tsx",
  "py",
  "java",
  "go",
  "rs",
  "php",
  "rb",
  "sql",
  "yml",
  "yaml",
  "xml"
]

/** Tipo que se guarda en Storage (el bucket solo acepta estos). */
const STORAGE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  md: "text/markdown",
  markdown: "text/markdown",
  csv: "text/csv",
  json: "application/json"
}

export type DocumentKind = "pdf" | "text"

/** Para el atributo `accept` del selector de archivos. */
export const ACCEPTED_EXTENSIONS = ["pdf", ...TEXT_EXTENSIONS]
  .map((extension) => `.${extension}`)
  .join(",")

/** `null` si el archivo no se puede leer. */
export function documentKind(fileName: string): DocumentKind | null {
  const extension = extensionOf(fileName)
  if (extension === "pdf") return "pdf"
  if (TEXT_EXTENSIONS.includes(extension)) return "text"
  return null
}

/** El tipo con el que se sube a Storage. */
export function storageType(fileName: string): string {
  return STORAGE_TYPES[extensionOf(fileName)] ?? "text/plain"
}

function extensionOf(fileName: string): string {
  return fileName.split(".").at(-1)?.toLowerCase() ?? ""
}
