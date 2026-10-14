/*
 * Qué tan riesgoso es un comando de PowerShell o bash, sin ejecutarlo:
 *
 * - readOnly: solo mira (Get-*, dir, cat, git status…) y no escribe a un
 *   archivo. Corre sin preguntar.
 * - dangerous: borra, apaga, cambia permisos o el registro, descarga y
 *   ejecuta, o esconde lo que corre (base64, un comando en una variable)…
 *   Siempre pregunta, también en modo Auto.
 * - normal: todo lo demás (npm install, node app.js, git commit…). Pregunta
 *   en modo Manual.
 *
 * Un comando vale lo de su parte más riesgosa: cada comando simple (`;`,
 * `&&`, `|`, `||`), lo que va dentro de bloques (`% { … }`, `( … )`,
 * `$( … )`), lo que corre otra consola (`cmd /c …`, `pwsh -c …`), lo que
 * lanzan `xargs`, `env`, `find -exec`… y los métodos que llama
 * (`$_.Delete()`). Es una ayuda para decidir cuándo preguntar, no un
 * aislamiento: en modo Auto, `node x.js` corre el código que sea.
 */
import {
  type Dialect,
  blocks,
  defaultDialect,
  hasEncodedCommand,
  splitCommand,
  withoutBlocks
} from "./command-split"

export type CommandRisk = "readOnly" | "normal" | "dangerous"

const DANGEROUS_HEADS = new Set([
  // Borrar o vaciar.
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
  "unlink",
  "shred",
  "srm",
  "truncate",
  "wipefs",
  // Discos y arranque.
  "format",
  "format-volume",
  "diskpart",
  "initialize-disk",
  "remove-partition",
  "dd",
  "mkfs",
  "bcdedit",
  "bootrec",
  "vssadmin",
  "wbadmin",
  "cipher",
  "sdelete",
  "fsutil",
  // Apagar o matar.
  "stop-computer",
  "restart-computer",
  "shutdown",
  "logoff",
  "reboot",
  "halt",
  "poweroff",
  "stop-process",
  "spps",
  "taskkill",
  "kill",
  "killall",
  "pkill",
  // Permisos, usuarios y seguridad.
  "set-executionpolicy",
  "takeown",
  "icacls",
  "cacls",
  "attrib",
  "chmod",
  "chown",
  "chgrp",
  "chattr",
  "sudo",
  "su",
  "doas",
  "runas",
  "passwd",
  "visudo",
  "useradd",
  "userdel",
  "usermod",
  "new-localuser",
  "set-localuser",
  "remove-localuser",
  "disable-mppreference",
  "set-mppreference",
  "set-netfirewallprofile",
  "disable-netfirewallrule",
  "launchctl",
  // Correr texto como código.
  "invoke-expression",
  "iex",
  "eval",
  // Desinstalar.
  "uninstall-package",
  "remove-appxpackage"
])

// Lo peligroso que depende de los argumentos.
const DANGEROUS_PATTERNS = [
  /\breg(\.exe)?\s+(add|delete|import|load|restore|unload)\b/,
  /\bhk(lm|cu|cr|u|cc):/,
  /\bnet\s+(user|localgroup|share|accounts)\b/,
  /-verb\s+runas\b/,
  /\bgit\s+reset\s+--hard\b/,
  /\bgit\s+clean\s+-[a-z]*f/,
  /\bgit\s+push\b.*(\s--force\b|\s-f\b|\s--force-with-lease\b|\s\+\S)/,
  /\b(winget|choco|scoop|brew|apt|apt-get|dnf|yum|pacman)\s+(uninstall|remove|purge|erase)\b/,
  /\b(downloadstring|downloadfile|downloaddata)\b/,
  /\[scriptblock\]::create\b/,
  // `.ForEach('Delete')`: el nombre del método va como texto.
  /\.foreach\s*\(\s*["'](delete|kill)/,
  /\$executioncontext\.invokecommand\b/,
  /\b(systemctl|service)\s+(stop|disable|mask|kill)\b/,
  /\bdiskutil\s+(erase|zero|partition|unmount)/,
  /\bcrontab\s+-r\b/,
  // Un alias que apunta a algo peligroso (`sal x Remove-Item; x archivo`).
  /\b(set-alias|new-alias|sal|nal)\b[^;|]*\b(remove-item|rm|del|stop-process|invoke-expression|iex)\b/
]

// Otras consolas: lo que ejecutan va en sus argumentos.
const NESTED_SHELLS = new Set([
  "cmd",
  "powershell",
  "pwsh",
  "bash",
  "sh",
  "zsh",
  "dash",
  "fish",
  "wsl",
  "start-process",
  "start",
  "saps",
  "invoke-command",
  "icm",
  "start-job",
  "osascript"
])

// Lanzan el comando que va detrás: se clasifica ese.
const WRAPPERS = new Set([
  "xargs",
  "env",
  "nohup",
  "time",
  "nice",
  "timeout",
  "stdbuf",
  "command",
  "builtin",
  "exec",
  "caffeinate",
  "watch",
  "then",
  "do",
  "else",
  "elif",
  "if",
  "while",
  "until",
  "!"
])

const READ_ONLY_HEADS = new Set([
  // PowerShell / Windows.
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
  "whoami",
  "hostname",
  "echo",
  "test-path",
  "resolve-path",
  "split-path",
  "join-path",
  "select-string",
  "sls",
  "measure-object",
  "measure",
  "measure-command",
  "sort-object",
  "sort",
  "select-object",
  "select",
  "where-object",
  "?",
  "group-object",
  "compare-object",
  "format-table",
  "ft",
  "format-list",
  "fl",
  "format-wide",
  "out-string",
  "out-host",
  "out-null",
  "tree",
  "ver",
  "systeminfo",
  "ipconfig",
  "tasklist",
  "findstr",
  "nvidia-smi",
  // bash / macOS / Linux.
  "head",
  "tail",
  "wc",
  "grep",
  "egrep",
  "fgrep",
  "which",
  "whereis",
  "uname",
  "date",
  "file",
  "stat",
  "du",
  "df",
  "less",
  "id",
  "uptime",
  "ps",
  "realpath",
  "dirname",
  "basename",
  "diff",
  "cmp",
  "cut",
  "tr",
  "jq",
  "printenv",
  "printf",
  "true",
  "false",
  "test",
  "[",
  "sw_vers",
  "lsof",
  // Palabras de control (lo que corre va en sus bloques o detrás).
  "for",
  "foreach",
  "in",
  "switch",
  "try",
  "catch",
  "finally",
  "elseif",
  "fi",
  "done",
  "esac",
  "function"
])

// Cmdlets de solo lectura por su verbo.
const READ_ONLY_VERBS =
  /^(get|test|convertto|convertfrom|write|format|measure|select|show)-[a-z]+$/

// Herramientas que también escriben: solo estos subcomandos son de lectura.
const READ_ONLY_SUB: Record<string, RegExp> = {
  git: /^git\s+((status|log|diff|show|rev-parse|ls-files|ls-tree|blame|describe|shortlog|cat-file|reflog\s+show|stash\s+list)\b(?!.*(--output|--ext-diff|--textconv|\s-o\b|--open-files-in-pager))|grep\b(?!.*(\s-o\b|--open-files-in-pager))|remote(\s+-v|\s+show(\s+\S+)?|\s+get-url\s+\S+)?$|branch(\s+(-a|-r|-v|-vv|-av|--all|--remotes|--list|--show-current|--merged|--no-merged|--contains(\s+\S+)?))*$|tag(\s+(-l|--list)(\s+\S+)?)?$|config\s+(--get(-all)?|--list|-l)\b)/,
  node: /^node\s+(-v|--version)$/,
  npm: /^npm\s+(-v|--version|ls|list|outdated|view|config\s+get)\b/,
  pnpm: /^pnpm\s+(-v|--version|ls|list|outdated|why)\b/,
  yarn: /^yarn\s+(-v|--version|list|why)\b/,
  python: /^python3?\s+(-v|--version|-V)$/,
  python3: /^python3\s+(-v|--version|-V)$/,
  py: /^py\s+(-0|--list|-V|--version)$/,
  pip: /^pip3?\s+(-V|--version|list|show|freeze)\b/,
  dotnet: /^dotnet\s+(--info|--version|--list-sdks|--list-runtimes)$/,
  java: /^java\s+(-version|--version)$/,
  go: /^go\s+(version|env)\b/,
  cargo: /^cargo\s+(--version|-V)$/,
  rustc: /^rustc\s+(--version|-V)$/,
  code: /^code\s+(--version|-v|--list-extensions)$/,
  winget: /^winget\s+(list|search|show)\b/,
  // `rg --pre` corre un programa por cada archivo.
  rg: /^rg\b(?!.*--pre\b)/,
  // `find -exec / -delete` se revisan aparte; `-fprint` escribe.
  find: /^find\b(?!.*\s-(fprint|fprint0|fprintf|fls)\b)/
}

// Escribir a un archivo ya no es solo mirar.
const WRITES =
  /(^|[^2])>{1,2}(?!\s*\$null)|\b(out-file|set-content|add-content|new-item|ni|copy-item|cp|copy|move-item|mv|move|rename-item|ren|mkdir|md|tee-object|tee|export-[a-z]+)\b|\bsort(-object)?\b[^|;]*\s[-/]o\b/

// Métodos de .NET que borran o matan; los que no están en SAFE_METHODS cuentan como normales.
const DANGEROUS_METHODS =
  /^(delete|deletesubkey\w*|deletevalue|kill|terminate|encrypt|decrypt|setaccesscontrol|format)$/
const SAFE_METHODS =
  /^(to\w*|get\w*|add(days|hours|minutes|seconds|months|years|milliseconds|ticks)|trim\w*|startswith|endswith|contains\w*|split|substring|replace|indexof\w*|lastindexof\w*|padleft|padright|equals|compareto|format|join|insert|remove|normalize|match(es)?|isnullorempty|isnullorwhitespace|round|floor|ceiling|truncate|abs|max|min|pow|sqrt|parse|tryparse|hasflag|where|foreach|exists|count|reverse|sort|clone)$/
const SAFE_TYPES =
  /^(system\.)?(math|string|char|int|int32|int64|long|double|decimal|bool|byte|datetime|timespan|guid|regex|text\.regularexpressions\.regex|convert|bitconverter|io\.path|text\.encoding|uri|version|array|enum|environment)$/

/** El riesgo de un comando completo. */
export function classifyCommand(
  command: string,
  dialect: Dialect = defaultDialect()
): CommandRisk {
  return classify(command.trim().toLowerCase(), dialect, 0)
}

/** ¿Lleva bloques, subcomandos u otra consola? (en un turno contaminado, pregunta). */
export function isCompoundCommand(
  command: string,
  dialect: Dialect = defaultDialect()
): boolean {
  const text = command.toLowerCase()
  return (
    blocks(text, dialect).length > 0 ||
    /(^|\s)&\s*\S|\s-(exec|execdir|ok|okdir)\b|\bxargs\b/.test(text)
  )
}

function classify(text: string, dialect: Dialect, depth: number): CommandRisk {
  if (!text) return "readOnly"
  // Más hondo que esto no lo escribe nadie a mano: mejor preguntar.
  if (depth > 6) return "normal"
  if (hasEncodedCommand(text)) return "dangerous"
  if (DANGEROUS_PATTERNS.some((pattern) => pattern.test(text))) {
    return "dangerous"
  }

  let risk: CommandRisk = "readOnly"
  for (const block of blocks(text, dialect)) {
    risk = higher(risk, classify(block, dialect, depth + 1))
    if (risk === "dangerous") return risk
  }
  for (const part of splitCommand(withoutBlocks(text, dialect), dialect)) {
    risk = higher(risk, classifyPart(part, dialect, depth))
    if (risk === "dangerous") return risk
  }
  if (risk === "readOnly" && WRITES.test(text)) return "normal"
  return risk
}

/** Un comando simple (sin `;`, `|`… y con sus bloques ya vacíos). */
function classifyPart(
  part: string,
  dialect: Dialect,
  depth: number
): CommandRisk {
  const raw = tokens(part)
  // `& (…)` / `& $(…)`: el comando sale de una expresión (un `{ … }` ya se revisó).
  const called =
    raw[0] === "&" ? raw[1] : raw[0]?.startsWith("&") ? raw[0].slice(1) : null
  if (called && /^[$@]?\(/.test(called)) return "dangerous"
  let words = raw.filter((word) => !isEmptyBlock(word))
  if (words.length === 0) return "readOnly"

  // `& algo` / `. script.ps1`: se ejecuta lo que sigue.
  let invoked = false
  if (words[0] === "&" || words[0] === ".") {
    invoked = true
    words = words.slice(1)
  } else if (words[0].startsWith("&")) {
    invoked = true
    words = [words[0].slice(1), ...words.slice(1)]
  }
  if (words.length === 0) return "readOnly"

  // `$x = <comando>` corre el comando; `VAR=1 comando` en bash también.
  if (/^\$[\w:.[\]{}]+$/.test(words[0]) && /^[+\-*/]?=$/.test(words[1] ?? "")) {
    return classifyPart(words.slice(2).join(" "), dialect, depth)
  }
  const assignment = /^(\$?)[\w:.[\]{}]+=/.exec(words[0])
  if (assignment && !invoked) {
    // `$x=Remove-Item y` sin espacios: lo de la derecha también corre.
    const rest = assignment[1]
      ? [words[0].slice(assignment[0].length), ...words.slice(1)]
      : words.slice(1)
    return classifyPart(rest.join(" "), dialect, depth)
  }

  const methods = dialect === "powershell" ? methodRisk(part) : "readOnly"
  if (methods === "dangerous") return methods

  const rawHead = words[0]
  // En PowerShell, un texto o variable solo (sin `&`) es un valor, no un comando.
  if (dialect === "powershell" && isExpression(rawHead)) {
    // `& "C:\Program Files\x.exe"` es un programa; `& $c` o `& (…)`, quién sabe.
    if (!invoked) return methods
    if (!/^["']/.test(rawHead)) return "dangerous"
  }
  // Un comando que sale de una variable (`$cmd x`, `& $c`): no se sabe qué es.
  if (rawHead.startsWith("$")) return "dangerous"

  const head = commandName(rawHead)
  const args = words.slice(1)
  if (DANGEROUS_HEADS.has(head) || head.startsWith("mkfs.")) return "dangerous"

  if (WRAPPERS.has(head)) {
    const rest = skipOptions(args)
    return higher(methods, classifyPart(rest.join(" "), dialect, depth + 1))
  }

  if (NESTED_SHELLS.has(head)) {
    // Una palabra peligrosa en cualquier argumento (`start-process -argumentlist 'rm x'`).
    if (args.some((word) => DANGEROUS_HEADS.has(commandName(word)))) {
      return "dangerous"
    }
    // `Start-Process prog -ArgumentList '…'`: el programa y sus argumentos son el comando.
    const payload = ["start-process", "saps", "start"].includes(head)
      ? args
          .filter(
            (word) =>
              !/^-(filepath|argumentlist|args?|wait|nonewwindow|passthru)$/.test(
                word
              )
          )
          .map((word) => word.replace(/^["']|["']$/g, ""))
          .join(" ")
      : nestedPayload(args)
    return higher(
      "normal",
      classify(payload, nestedDialect(head, dialect), depth + 1)
    )
  }

  if (head === "foreach-object" || head === "%") {
    // `% Delete`: llama ese método en cada elemento.
    const member = args.find((word) => !word.startsWith("-"))
    if (!member) return methods
    return DANGEROUS_METHODS.test(member) ? "dangerous" : "normal"
  }

  if (head === "find") {
    const exec = args.findIndex((word) =>
      /^-(exec|execdir|ok|okdir)$/.test(word)
    )
    if (args.includes("-delete")) return "dangerous"
    if (exec >= 0) {
      const command = args
        .slice(exec + 1)
        .filter((word) => !/^[;+]$|^\\;$/.test(word))
      return higher(
        "normal",
        classifyPart(command.join(" "), dialect, depth + 1)
      )
    }
  }

  if (isReadOnlyPart(head, words.join(" "))) return methods
  return "normal"
}

function isReadOnlyPart(head: string, part: string) {
  if (READ_ONLY_VERBS.test(head)) return true
  if (READ_ONLY_HEADS.has(head)) return true
  const sub = READ_ONLY_SUB[head]
  return sub ? sub.test(part.replace(/^\S+/, head)) : false
}

/*
 * Llamadas a métodos de .NET: `$_.Delete()`, `[IO.File]::Delete(x)`.
 * Fuera de comillas (un texto que dice «.delete()» no corre nada).
 */
function methodRisk(part: string): CommandRisk {
  const code = part.replace(/'[^']*'|"[^"]*"/g, "''")
  let risk: CommandRisk = "readOnly"
  for (const match of code.matchAll(/\[([\w.]+)\]::(\w+)/g)) {
    const [, type, member] = match
    if (/(^|\.)(file|directory|fileinfo|directoryinfo)$/.test(type)) {
      if (/^delete/.test(member)) return "dangerous"
      if (!/^(read\w*|exists|get\w*|open(read|text))$/.test(member)) {
        risk = "normal"
      }
      continue
    }
    if (!SAFE_TYPES.test(type) || /^set/.test(member)) risk = "normal"
  }
  for (const match of code.matchAll(/\.(\w+)\s*\(/g)) {
    const method = match[1]
    if (DANGEROUS_METHODS.test(method)) return "dangerous"
    if (!SAFE_METHODS.test(method)) risk = "normal"
  }
  return risk
}

/** `$x`, `"texto"`, `[tipo]::x`, `@(…)`, `(…)`, `3`… */
function isExpression(word: string) {
  return /^[$"'[@(\d-]/.test(word)
}

/** Las palabras de un comando simple; un texto entre comillas es una sola. */
function tokens(part: string): string[] {
  return part.match(/(?:"[^"]*"?|'[^']*'?|\S)+/g) ?? []
}

/** `{}` / `()` / `$()` que quedan al vaciar los bloques. */
function isEmptyBlock(word: string) {
  return /^[$@<]?[({][)}][;,]?$/.test(word)
}

/** `C:\Tools\rm.exe`, `"rm"`, `/bin/rm` → `rm`. */
function commandName(word: string) {
  const unquoted = word.replace(/^["']+|["']+$/g, "")
  const base = unquoted.split(/[\\/]/).pop() ?? unquoted
  return base.replace(/\.(exe|com|cmd|bat)$/, "")
}

/** Las opciones y `VAR=valor` de un lanzador (`nice -n 5`, `xargs -I {}`). */
function skipOptions(args: string[]) {
  let index = 0
  while (index < args.length) {
    const word = args[index]
    if (
      word.startsWith("-") ||
      /^\d+[smhd]?$/.test(word) ||
      /^\w+=/.test(word)
    ) {
      index += 1
      continue
    }
    break
  }
  return args.slice(index)
}

/** Lo que va a correr la otra consola (`cmd /c del x` → `del x`). */
function nestedPayload(args: string[]) {
  const flag = args.findIndex((word) =>
    /^(\/c|\/k|-c|-co|-com\w*|--command|-e|--exec|-scriptblock|-argumentlist|-args?)$/.test(
      word
    )
  )
  const rest = flag >= 0 ? args.slice(flag + 1) : skipOptions(args)
  const text = rest.join(" ").trim()
  // Las comillas que envuelven todo el comando no son parte de él.
  const unquoted = /^(["'])([\s\S]*)\1$/.exec(text)
  return unquoted ? unquoted[2] : text
}

function nestedDialect(head: string, current: Dialect): Dialect {
  if (
    [
      "powershell",
      "pwsh",
      "start-process",
      "saps",
      "icm",
      "invoke-command",
      "start-job"
    ].includes(head)
  ) {
    return "powershell"
  }
  if (["bash", "sh", "zsh", "dash", "fish", "wsl"].includes(head))
    return "posix"
  return current
}

function higher(a: CommandRisk, b: CommandRisk): CommandRisk {
  const order: CommandRisk[] = ["readOnly", "normal", "dangerous"]
  return order.indexOf(a) >= order.indexOf(b) ? a : b
}
