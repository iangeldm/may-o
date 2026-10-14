import { execFile } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { currentPlatform } from "../../platform"
import { cleanEnv } from "../shell/shell"

/*
 * El formateador del proyecto tras cada fs_write / fs_edit (como OpenCode):
 * Biome o Prettier si el proyecto los usa, Ruff o Black en Python, gofmt en
 * Go. Solo con señales del proyecto (su configuración o su dependencia): un
 * proyecto sin formateador queda como lo dejó el modelo. Se corre el programa
 * directo, sin consola, con un tope de tiempo; si falla, el cambio queda y se
 * avisa.
 */

export interface FormatResult {
  formatter: string
  /** Lo que dijo el formateador si falló (un error de sintaxis, casi siempre). */
  error?: string
}

/** Un programa y sus argumentos; `node` corre con el Node de este proceso. */
export type FormatCommand = { program: string | "node"; args: string[] }

export interface Formatter {
  name: string
  extensions: readonly string[]
  /** El comando para este archivo, o `null` si el proyecto no lo usa. */
  command(file: string, root: string): FormatCommand | null
}

const TIMEOUT_MS = 10_000
const WINDOWS = currentPlatform().id === "windows"

const JS_EXTENSIONS = [
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".json",
  ".jsonc",
  ".css",
  ".scss",
  ".less",
  ".html",
  ".vue",
  ".md",
  ".mdx",
  ".yaml",
  ".yml",
  ".graphql"
] as const

const PRETTIER_CONFIGS = [
  ".prettierrc",
  ".prettierrc.json",
  ".prettierrc.json5",
  ".prettierrc.yaml",
  ".prettierrc.yml",
  ".prettierrc.toml",
  ".prettierrc.js",
  ".prettierrc.cjs",
  ".prettierrc.mjs",
  ".prettierrc.ts",
  "prettier.config.js",
  "prettier.config.cjs",
  "prettier.config.mjs",
  "prettier.config.ts"
]

export const FORMATTERS: readonly Formatter[] = [
  {
    name: "biome",
    extensions: [
      ".js",
      ".jsx",
      ".mjs",
      ".cjs",
      ".ts",
      ".tsx",
      ".json",
      ".jsonc",
      ".css"
    ],
    command(file, root) {
      if (!upward(file, root, (dir) => has(dir, "biome.json", "biome.jsonc")))
        return null
      const bin = packageBin(path.dirname(file), "@biomejs/biome", "biome")
      return bin
        ? { program: "node", args: [bin, "format", "--write", file] }
        : null
    }
  },
  {
    name: "prettier",
    extensions: JS_EXTENSIONS,
    command(file, root) {
      const uses = upward(
        file,
        root,
        (dir) =>
          has(dir, ...PRETTIER_CONFIGS) ||
          packageMentions(path.join(dir, "package.json"), "prettier")
      )
      if (!uses) return null
      const bin = packageBin(path.dirname(file), "prettier", "prettier")
      return bin
        ? { program: "node", args: [bin, "--write", "--ignore-unknown", file] }
        : null
    }
  },
  {
    name: "ruff",
    extensions: [".py", ".pyi"],
    command(file, root) {
      const uses = upward(
        file,
        root,
        (dir) =>
          has(dir, "ruff.toml", ".ruff.toml") ||
          fileContains(path.join(dir, "pyproject.toml"), "[tool.ruff")
      )
      const bin = uses && pythonTool(root, "ruff")
      return bin ? { program: bin, args: ["format", file] } : null
    }
  },
  {
    name: "black",
    extensions: [".py", ".pyi"],
    command(file, root) {
      const uses = upward(file, root, (dir) =>
        fileContains(path.join(dir, "pyproject.toml"), "[tool.black")
      )
      const bin = uses && pythonTool(root, "black")
      return bin ? { program: bin, args: ["--quiet", file] } : null
    }
  },
  {
    // gofmt es el formato de Go: no hace falta que el proyecto lo pida.
    name: "gofmt",
    extensions: [".go"],
    command(file) {
      const bin = onPath("gofmt")
      return bin ? { program: bin, args: ["-w", file] } : null
    }
  }
]

/**
 * Formatea `file` con el primero que el proyecto use. `root` es la carpeta
 * del proyecto: las señales se buscan entre el archivo y ella. `null` si
 * ninguno aplica.
 */
export async function formatFile(
  file: string,
  root: string,
  formatters: readonly Formatter[] = FORMATTERS
): Promise<FormatResult | null> {
  const extension = path.extname(file).toLowerCase()
  for (const formatter of formatters) {
    if (!formatter.extensions.includes(extension)) continue
    const command = formatter.command(file, root)
    if (!command) continue
    const error = await runFormatter(command, root)
    return error
      ? { formatter: formatter.name, error }
      : { formatter: formatter.name }
  }
  return null
}

function runFormatter(
  { program, args }: FormatCommand,
  cwd: string
): Promise<string | null> {
  const node = program === "node"
  return new Promise((resolve) => {
    execFile(
      node ? process.execPath : program,
      args,
      {
        cwd,
        timeout: TIMEOUT_MS,
        windowsHide: true,
        maxBuffer: 1_000_000,
        // En el escritorio, process.execPath es Electron: así se porta como Node.
        env: {
          ...cleanEnv(),
          ...(node && { ELECTRON_RUN_AS_NODE: "1" }),
          FORCE_COLOR: "0",
          NO_COLOR: "1"
        }
      },
      (error, stdout, stderr) => {
        if (!error) return resolve(null)
        const message = (error as { killed?: boolean }).killed
          ? `Tardó más de ${TIMEOUT_MS / 1000} s.`
          : `${stderr}${stdout}`.trim() || error.message
        resolve(message.slice(0, 1000))
      }
    )
  })
}

/** ¿Alguna carpeta entre la del archivo y `root` (incluida) cumple? */
function upward(file: string, root: string, test: (dir: string) => boolean) {
  const top = path.resolve(root)
  let dir = path.dirname(path.resolve(file))
  // Fuera del proyecto no se busca nada.
  const relative = path.relative(top, dir)
  if (relative.startsWith("..") || path.isAbsolute(relative)) return false
  for (;;) {
    if (test(dir)) return true
    if (path.relative(top, dir) === "") return false
    dir = path.dirname(dir)
  }
}

function has(dir: string, ...names: string[]) {
  return names.some((name) => existsSync(path.join(dir, name)))
}

function readText(file: string) {
  try {
    return readFileSync(file, "utf8")
  } catch {
    return null
  }
}

function fileContains(file: string, text: string) {
  return readText(file)?.includes(text) ?? false
}

/** ¿El package.json lo tiene como dependencia o como clave de configuración? */
function packageMentions(file: string, name: string) {
  const text = readText(file)
  if (!text) return false
  try {
    const json = JSON.parse(text) as Record<string, unknown>
    const deps = [json.dependencies, json.devDependencies].map(
      (value) => (value ?? {}) as Record<string, unknown>
    )
    return name in json || deps.some((value) => name in value)
  } catch {
    return false
  }
}

/**
 * El script de un paquete instalado (como lo resuelve Node: node_modules de
 * la carpeta y de las de arriba). Se corre con `node` para no depender de
 * los .cmd de Windows.
 */
function packageBin(from: string, name: string, binName: string) {
  let dir = path.resolve(from)
  for (;;) {
    const folder = path.join(dir, "node_modules", name)
    const manifest = readText(path.join(folder, "package.json"))
    if (manifest) {
      try {
        const { bin } = JSON.parse(manifest) as {
          bin?: string | Record<string, string>
        }
        const relative = typeof bin === "string" ? bin : bin?.[binName]
        if (relative && existsSync(path.join(folder, relative)))
          return path.join(folder, relative)
      } catch {
        // Un package.json roto: como si no estuviera.
      }
      return null
    }
    const parent = path.dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
}

/** Ruff o Black del entorno virtual del proyecto, o del PATH. */
function pythonTool(root: string, name: string) {
  const exe = WINDOWS ? `${name}.exe` : name
  for (const venv of [".venv", "venv"]) {
    const bin = path.join(root, venv, WINDOWS ? "Scripts" : "bin", exe)
    if (existsSync(bin)) return bin
  }
  return onPath(name)
}

/** Un ejecutable del PATH (en Windows, solo .exe: sin consola no corren los .cmd). */
function onPath(name: string) {
  const exe = WINDOWS ? `${name}.exe` : name
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    if (!dir) continue
    const candidate = path.join(dir, exe)
    if (existsSync(candidate)) return candidate
  }
  return null
}
