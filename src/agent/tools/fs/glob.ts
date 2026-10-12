/*
 * Patrones de archivos sencillos para buscar: `*` (en un nivel), `**`
 * (cualquier profundidad), `?` y `{a,b}`. Sin distinguir mayúsculas
 * (Windows). Un patrón sin "/" busca solo por nombre: `*.pdf`.
 */

export function globToRegExp(glob: string): RegExp {
  const pattern = glob.replace(/\\/g, "/")
  let source = ""
  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index]
    if (char === "*") {
      if (pattern[index + 1] === "*") {
        // `**/` = cero o más carpetas.
        const slash = pattern[index + 2] === "/"
        source += slash ? "(?:.*/)?" : ".*"
        index += slash ? 2 : 1
      } else {
        source += "[^/]*"
      }
    } else if (char === "?") {
      source += "[^/]"
    } else if (char === "{") {
      const end = pattern.indexOf("}", index)
      if (end === -1) {
        source += "\\{"
        continue
      }
      const options = pattern
        .slice(index + 1, end)
        .split(",")
        .map((option) => option.replace(/[.+^$()|[\]\\]/g, "\\$&"))
      source += `(?:${options.join("|")})`
      index = end
    } else {
      source += char.replace(/[.+^$()|[\]\\]/g, "\\$&")
    }
  }
  return new RegExp(`^${source}$`, "i")
}

/** ¿La ruta relativa (con "/") coincide? Sin "/" en el patrón, solo el nombre. */
export function matchesGlob(relative: string, glob: string): boolean {
  const target =
    glob.includes("/") || glob.includes("\\")
      ? relative.replace(/\\/g, "/")
      : (relative.split(/[\\/]/).pop() ?? relative)
  return globToRegExp(glob).test(target)
}
