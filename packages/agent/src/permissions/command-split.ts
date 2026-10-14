/*
 * Parte un comando de PowerShell o bash en sus comandos simples, sin
 * ejecutarlo: `git status && rm -rf x` son dos decisiones, no una. Respeta
 * comillas y `$( … )` para no partir dentro de un texto. No es un parser
 * completo (opencode usa tree-sitter); basta para decidir permisos.
 *
 * El escape cambia según la consola: en PowerShell es el acento grave y la
 * barra invertida es solo parte de una ruta (`"C:\temp\"` cierra la comilla);
 * en bash es la barra invertida (fuera de comillas simples).
 */

export type Dialect = "powershell" | "posix"

/** La consola que usa la terminal del agente en este equipo. */
export function defaultDialect(): Dialect {
  return process.platform === "win32" ? "powershell" : "posix"
}

/** ¿`char` escapa al siguiente en esta consola (fuera de comillas simples)? */
function isEscape(char: string, dialect: Dialect) {
  return dialect === "powershell" ? char === "`" : char === "\\"
}

/** Los comandos simples de una línea de comandos, en orden. */
export function splitCommand(
  command: string,
  dialect: Dialect = defaultDialect()
): string[] {
  const parts: string[] = []
  let current = ""
  let quote: '"' | "'" | null = null
  let depth = 0

  for (let i = 0; i < command.length; i++) {
    const char = command[i]
    const next = command[i + 1]

    if (quote) {
      current += char
      if (quote === '"' && isEscape(char, dialect) && next !== undefined) {
        current += next
        i += 1
      } else if (char === quote) {
        quote = null
      }
      continue
    }
    if (isEscape(char, dialect) && next !== undefined) {
      current += char + next
      i += 1
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      current += char
      continue
    }
    if (char === "$" && next === "(") {
      depth += 1
      current += "$("
      i += 1
      continue
    }
    if (depth > 0) {
      if (char === "(") depth += 1
      if (char === ")") depth -= 1
      current += char
      continue
    }
    const two = char + (next ?? "")
    if (two === "&&" || two === "||") {
      push(parts, current)
      current = ""
      i += 1
      continue
    }
    // `&` solo, al final o entre comandos, es «en segundo plano» en bash.
    const background =
      char === "&" &&
      dialect === "posix" &&
      next !== ">" &&
      command[i - 1] !== ">"
    if (
      char === ";" ||
      char === "|" ||
      char === "\n" ||
      char === "\r" ||
      background
    ) {
      push(parts, current)
      current = ""
      continue
    }
    current += char
  }
  push(parts, current)
  return parts
}

/** Lo que va dentro de `$( … )` (también se revisa). */
export function subshells(command: string): string[] {
  const found: string[] = []
  const pattern = /\$\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g
  for (const match of command.matchAll(pattern)) found.push(match[1])
  return found
}

/*
 * Lo que va entre `{ … }` y `( … )` (bloques de script, agrupaciones,
 * `$( … )`, `@( … )`, `<( … )`) en el primer nivel, y en bash lo que va entre
 * acentos graves: también corre, así que se clasifica como un comando más
 * (`gci | % { Remove-Item $_ }`). Dentro de comillas simples nada corre;
 * dentro de dobles solo `$( … )` (y los acentos graves en bash).
 */
export function blocks(
  command: string,
  dialect: Dialect = defaultDialect()
): string[] {
  return blockRanges(command, dialect)
    .map(([start, end]) => command.slice(start, end).trim())
    .filter(Boolean)
}

/** El comando sin lo de dentro de sus bloques (`% { … }` → `% {}`). */
export function withoutBlocks(
  command: string,
  dialect: Dialect = defaultDialect()
): string {
  let text = ""
  let from = 0
  for (const [start, end] of blockRanges(command, dialect)) {
    text += command.slice(from, start)
    from = end
  }
  return text + command.slice(from)
}

function blockRanges(command: string, dialect: Dialect): [number, number][] {
  const found: [number, number][] = []
  let quote: '"' | "'" | null = null
  let start = -1
  let depth = 0
  let opener = ""

  for (let i = 0; i < command.length; i++) {
    const char = command[i]
    const next = command[i + 1]
    if (quote === "'") {
      if (char === "'") quote = null
      continue
    }
    if (isEscape(char, dialect) && next !== undefined) {
      i += 1
      continue
    }
    if (dialect === "posix" && char === "`" && depth === 0) {
      const closeAt = command.indexOf("`", i + 1)
      const end = closeAt < 0 ? command.length : closeAt
      found.push([i + 1, end])
      i = end
      continue
    }
    if (quote === '"') {
      if (char === '"') {
        quote = null
        continue
      }
      // En un texto entre comillas dobles solo `$( … )` se ejecuta.
      if (char === "$" && next === "(" && depth === 0) {
        const end = closing(command, i + 1)
        found.push([i + 2, end])
        i = end
      }
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      continue
    }
    if (char === "{" || char === "(") {
      if (depth === 0) {
        opener = char
        start = i + 1
      }
      if (char === opener) depth += 1
      continue
    }
    if (depth > 0 && char === (opener === "{" ? "}" : ")")) {
      depth -= 1
      if (depth === 0) found.push([start, i])
    }
  }
  // Un bloque sin cerrar también se revisa (PowerShell lo rechazaría, pero mejor de más).
  if (depth > 0 && start >= 0) found.push([start, command.length])
  return found
}

/** Dónde cierra el paréntesis que abre en `open` (o el final). */
function closing(text: string, open: number) {
  let depth = 0
  for (let i = open; i < text.length; i++) {
    if (text[i] === "(") depth += 1
    if (text[i] === ")") {
      depth -= 1
      if (depth === 0) return i
    }
  }
  return text.length
}

/*
 * `powershell -EncodedCommand <base64>`: el comando va en base64 (UTF-16LE).
 * Se decodifica para que la lista hardline también lo vea. PowerShell acepta
 * cualquier prefijo del parámetro (`-e`, `-ec`, `-enc`…).
 */
const ENCODED =
  /\b(?:powershell|pwsh)(?:\.exe)?\b[^\n]*?\s[-/](?:e|ec|en[a-z]*)\s+["']?([a-z0-9+/=]{4,})/gi

/** ¿Lleva un comando en base64 (`-EncodedCommand`)? */
export function hasEncodedCommand(command: string): boolean {
  return [...command.matchAll(ENCODED)].length > 0
}

/** Los comandos en base64 de `-EncodedCommand`, ya legibles. */
export function encodedPayloads(command: string): string[] {
  const found: string[] = []
  for (const match of command.matchAll(ENCODED)) {
    const text = Buffer.from(match[1], "base64").toString("utf16le")
    if (text.trim()) found.push(text)
  }
  return found
}

/*
 * El prefijo que se guarda con "Sí, siempre" (como opencode, arity.ts):
 * `git commit -m "x"` → `git commit`, `npm run dev` → `npm run dev`,
 * `node app.js` → `node`. Así se aprueba un tipo de comando, no uno exacto.
 */
const ARITY: Record<string, number> = {
  git: 2,
  npm: 2,
  pnpm: 2,
  yarn: 2,
  bun: 2,
  npx: 2,
  pip: 2,
  docker: 2,
  cargo: 2,
  go: 2,
  dotnet: 2,
  winget: 2,
  gh: 3,
  kubectl: 3
}

export function commandPrefix(command: string): string {
  const words = command.trim().replace(/^&\s*/, "").split(/\s+/)
  const head = (words[0] ?? "").toLowerCase()
  let size = ARITY[head] ?? 1
  // `npm run dev`: el script también cuenta.
  if (["npm", "pnpm", "yarn", "bun"].includes(head) && words[1] === "run") {
    size = 3
  }
  return words
    .slice(0, size)
    .filter((word) => !word.startsWith("-"))
    .join(" ")
    .toLowerCase()
}

function push(parts: string[], text: string) {
  const trimmed = text.trim()
  if (trimmed) parts.push(trimmed)
}
