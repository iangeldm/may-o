// Por extensión: el navegador no siempre manda el tipo de un .md o un .csv.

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

/** Para el atributo `accept` del selector de archivos. */
export const ACCEPTED_EXTENSIONS = ["pdf", ...TEXT_EXTENSIONS]
  .map((extension) => `.${extension}`)
  .join(",")
