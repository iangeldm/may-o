/*
 * Parte un comando de PowerShell o bash en sus comandos simples, sin
 * ejecutarlo: `git status && rm -rf x` son dos decisiones, no una. Respeta
 * comillas y `$( … )` para no partir dentro de un texto. No es un parser
 * completo (opencode usa tree-sitter); basta para decidir permisos.
 */

/** Los comandos simples de una línea de comandos, en orden. */
export function splitCommand(command: string): string[] {
  const parts: string[] = []
  let current = ""
  let quote: '"' | "'" | null = null
  let depth = 0

  for (let i = 0; i < command.length; i++) {
    const char = command[i]
    const next = command[i + 1]

    if (quote) {
      current += char
      // En PowerShell el escape es el acento grave; en bash, la barra.
      if ((char === "`" || char === "\\") && next !== undefined) {
        current += next
        i += 1
      } else if (char === quote) {
        quote = null
      }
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
    if (char === ";" || char === "|" || char === "\n" || char === "\r") {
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
