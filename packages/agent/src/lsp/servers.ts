import { existsSync } from "node:fs"
import path from "node:path"
import {
  NODE_ENV,
  onPath,
  packageBin,
  packageDir,
  pythonTool
} from "../tools/bins"
import { cleanEnv } from "../tools/shell/shell"
import type { LaunchCommand } from "./client"

/*
 * Qué servidor de lenguaje sirve para cada archivo y cómo se arranca. Solo
 * los que ya están: el del proyecto (node_modules, .venv), el que trae May-O
 * (typescript-language-server) o el del PATH. Nada se descarga.
 */

export interface LspServer {
  id: string
  extensions: readonly string[]
  /** Archivos que marcan la raíz del proyecto (el más cercano gana). */
  rootMarkers: readonly string[]
  languageId(extension: string): string
  /** Cómo arrancarlo para esta raíz, o `null` si no está. */
  command(root: string): LaunchCommand | null
}

const env = () => ({ ...cleanEnv(), NO_COLOR: "1" })

/** Desde dónde buscar lo que trae May-O (el CLI o el servidor del escritorio). */
function ownDirs() {
  return [
    process.argv[1] ? path.dirname(process.argv[1]) : "",
    process.cwd()
  ].filter(Boolean)
}

function nodeScript(script: string, args: string[]): LaunchCommand {
  return {
    program: process.execPath,
    args: [script, ...args],
    env: { ...env(), ...NODE_ENV }
  }
}

const TS_LANGUAGES: Record<string, string> = {
  ".ts": "typescript",
  ".mts": "typescript",
  ".cts": "typescript",
  ".tsx": "typescriptreact",
  ".js": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".jsx": "javascriptreact"
}

export const LSP_SERVERS: readonly LspServer[] = [
  {
    id: "typescript",
    extensions: Object.keys(TS_LANGUAGES),
    rootMarkers: ["tsconfig.json", "jsconfig.json", "package.json"],
    languageId: (extension) => TS_LANGUAGES[extension] ?? "typescript",
    command(root) {
      // tsserver es el del proyecto: sin `typescript` instalado no hay tipos.
      const typescript = packageDir(root, "typescript")
      const tsserver = typescript && path.join(typescript, "lib", "tsserver.js")
      if (!tsserver || !existsSync(tsserver)) return null
      const script = [root, ...ownDirs()]
        .map((dir) =>
          packageBin(
            dir,
            "typescript-language-server",
            "typescript-language-server"
          )
        )
        .find(Boolean)
      if (!script) return null
      return {
        ...nodeScript(script, ["--stdio"]),
        initializationOptions: {
          tsserver: { path: tsserver },
          preferences: { includeCompletionsForModuleExports: false }
        }
      }
    }
  },
  {
    id: "python",
    extensions: [".py", ".pyi"],
    rootMarkers: [
      "pyproject.toml",
      "setup.py",
      "setup.cfg",
      "requirements.txt"
    ],
    languageId: () => "python",
    command(root) {
      for (const name of ["basedpyright", "pyright"]) {
        const script = packageBin(root, name, `${name}-langserver`)
        if (script) return nodeScript(script, ["--stdio"])
      }
      const pyright =
        pythonTool(root, "basedpyright-langserver") ??
        pythonTool(root, "pyright-langserver")
      if (pyright) return { program: pyright, args: ["--stdio"], env: env() }
      const pylsp = pythonTool(root, "pylsp")
      return pylsp ? { program: pylsp, args: [], env: env() } : null
    }
  },
  {
    id: "go",
    extensions: [".go"],
    rootMarkers: ["go.work", "go.mod"],
    languageId: () => "go",
    command() {
      const gopls = onPath("gopls")
      return gopls ? { program: gopls, args: [], env: env() } : null
    }
  },
  {
    id: "rust",
    extensions: [".rs"],
    rootMarkers: ["Cargo.toml"],
    languageId: () => "rust",
    command() {
      const analyzer = onPath("rust-analyzer")
      return analyzer ? { program: analyzer, args: [], env: env() } : null
    }
  }
]

export function serverFor(
  file: string,
  servers: readonly LspServer[] = LSP_SERVERS
): LspServer | null {
  const extension = path.extname(file).toLowerCase()
  return servers.find((server) => server.extensions.includes(extension)) ?? null
}

/**
 * La raíz del archivo para ese servidor: la carpeta más cercana con una de
 * sus marcas, sin salir de la carpeta de trabajo (si no hay, ella misma).
 */
export function rootFor(file: string, workspace: string, server: LspServer) {
  const top = path.resolve(workspace)
  let dir = path.dirname(path.resolve(file))
  for (;;) {
    if (
      server.rootMarkers.some((marker) => existsSync(path.join(dir, marker)))
    ) {
      return dir
    }
    if (path.relative(top, dir) === "") return top
    const parent = path.dirname(dir)
    if (parent === dir) return top
    dir = parent
  }
}
