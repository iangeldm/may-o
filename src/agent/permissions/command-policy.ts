/*
 * Qué tan riesgoso es un comando de PowerShell, sin ejecutarlo:
 *
 * - readOnly: solo mira (Get-*, dir, cat, git status…) y no escribe a un
 *   archivo. Corre sin preguntar.
 * - dangerous: borra, apaga, cambia permisos o el registro, descarga y
 *   ejecuta… Siempre pregunta, también en modo Auto.
 * - normal: todo lo demás (npm install, node app.js, git commit…). Pregunta
 *   en modo Manual.
 *
 * Un comando encadenado (`;`, `&&`, `|`, `||`) vale lo de su parte más
 * riesgosa. Se mira el comando de cada parte (así «npm run format» no es
 * «format»); dentro de otra consola (`cmd /c …`, `pwsh -c …`) se mira todo.
 */
import { splitCommand, subshells } from "./command-split"

export type CommandRisk = "readOnly" | "normal" | "dangerous"

const DANGEROUS_HEADS = new Set([
  "remove-item",
  "rm",
  "rmdir",
  "rd",
  "del",
  "erase",
  "ri",
  "clear-content",
  "clc",
  "clear-item",
  "cli",
  "clear-recyclebin",
  "clear-disk",
  "format",
  "format-volume",
  "diskpart",
  "initialize-disk",
  "remove-partition",
  "stop-computer",
  "restart-computer",
  "shutdown",
  "logoff",
  "stop-process",
  "spps",
  "taskkill",
  "kill",
  "set-executionpolicy",
  "bcdedit",
  "bootrec",
  "vssadmin",
  "wbadmin",
  "cipher",
  "sdelete",
  "fsutil",
  "takeown",
  "icacls",
  "cacls",
  "attrib",
  "new-localuser",
  "set-localuser",
  "remove-localuser",
  "disable-mppreference",
  "set-mppreference",
  "invoke-expression",
  "iex",
  "uninstall-package",
  "remove-appxpackage",
  "set-netfirewallprofile",
  "disable-netfirewallrule"
])

// Lo peligroso que depende de los argumentos.
const DANGEROUS_PATTERNS = [
  /\breg(\.exe)?\s+(add|delete|import|load|restore|unload)\b/,
  /\bhk(lm|cu|cr|u|cc):/,
  /\bnet\s+(user|localgroup|share|accounts)\b/,
  /-verb\s+runas\b/,
  /\bgit\s+reset\s+--hard\b/,
  /\bgit\s+clean\s+-[a-z]*f/,
  /\bgit\s+push\b.*(\s--force\b|\s-f\b)/,
  /\b(winget|choco|scoop)\s+uninstall\b/,
  /\b(downloadstring|downloadfile)\b/
]

// Otras consolas: lo que ejecutan va escondido en sus argumentos.
const NESTED_SHELLS = new Set([
  "cmd",
  "cmd.exe",
  "powershell",
  "powershell.exe",
  "pwsh",
  "pwsh.exe",
  "bash",
  "wsl",
  "start-process",
  "start",
  "saps"
])

const READ_ONLY_HEADS = new Set([
  "dir",
  "ls",
  "gci",
  "cat",
  "type",
  "gc",
  "more",
  "pwd",
  "gl",
  "where",
  "where.exe",
  "whoami",
  "hostname",
  "echo",
  "write-output",
  "write-host",
  "test-path",
  "resolve-path",
  "select-string",
  "sls",
  "measure-object",
  "measure",
  "sort-object",
  "sort",
  "select-object",
  "select",
  "where-object",
  "?",
  "foreach-object",
  "%",
  "format-table",
  "ft",
  "format-list",
  "fl",
  "out-string",
  "tree",
  "ver",
  "systeminfo",
  "ipconfig",
  "ping",
  "tasklist",
  "nslookup",
  "findstr",
  "find",
  "nvidia-smi"
])

// Herramientas que también escriben: solo estos subcomandos son de lectura.
const READ_ONLY_SUB: Record<string, RegExp> = {
  git: /^git\s+(status|log|diff|show|rev-parse|ls-files|blame|describe|remote(\s+-v)?|branch(\s+(-a|-v|-av|--list))?)\b(?!.*\s-(d|D|m|M)\b)/,
  node: /^node\s+(-v|--version)$/,
  npm: /^npm\s+(-v|--version|ls|list|outdated|view|config\s+get)\b/,
  pnpm: /^pnpm\s+(-v|--version|ls|list|outdated|why)\b/,
  yarn: /^yarn\s+(-v|--version|list|why)\b/,
  python: /^python\s+(-v|--version|-V)$/,
  py: /^py\s+(-0|--list|-V|--version)$/,
  pip: /^pip\s+(-V|--version|list|show|freeze)\b/,
  dotnet: /^dotnet\s+(--info|--version|--list-sdks|--list-runtimes)$/,
  java: /^java\s+(-version|--version)$/,
  go: /^go\s+(version|env)\b/,
  cargo: /^cargo\s+(--version|-V)$/,
  rustc: /^rustc\s+(--version|-V)$/,
  code: /^code\s+(--version|-v|--list-extensions)$/,
  winget: /^winget\s+(list|search|show)\b/
}

// Escribir a un archivo ya no es solo mirar.
const WRITES =
  /(^|[^2])>{1,2}(?!\s*\$null)|\b(out-file|set-content|add-content|new-item|ni|copy-item|cp|copy|move-item|mv|move|rename-item|ren|mkdir|md|tee-object|tee)\b/

export function classifyCommand(command: string): CommandRisk {
  const text = command.trim().toLowerCase()
  if (!text) return "readOnly"
  if (DANGEROUS_PATTERNS.some((pattern) => pattern.test(text)))
    return "dangerous"

  // Cada comando simple (respetando comillas) y lo que corre dentro de $( … ).
  const parts = [text, ...subshells(text)].flatMap(splitCommand)
  let risk: CommandRisk = "readOnly"
  for (const part of parts) {
    const words = part.replace(/^&\s*/, "").split(/\s+/)
    const head = words[0]
    if (DANGEROUS_HEADS.has(head)) return "dangerous"
    if (NESTED_SHELLS.has(head)) {
      if (
        words
          .slice(1)
          .some((word) => DANGEROUS_HEADS.has(word.replace(/^["'/]+/, "")))
      ) {
        return "dangerous"
      }
      risk = "normal"
      continue
    }
    if (!isReadOnlyPart(head, part)) risk = "normal"
  }
  if (risk === "readOnly" && WRITES.test(text)) return "normal"
  return risk
}

function isReadOnlyPart(head: string, part: string) {
  if (/^get-[a-z]+$/.test(head)) return true
  if (READ_ONLY_HEADS.has(head)) return true
  const sub = READ_ONLY_SUB[head]
  return sub ? sub.test(part) : false
}
