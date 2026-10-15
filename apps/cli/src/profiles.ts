import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync
} from "node:fs"
import path from "node:path"
import { PROFILE_NAME, activeProfile, baseHome } from "./config"

/*
 * `mayo profiles …`: varios agentes aislados en el mismo equipo. Cada perfil
 * tiene su config (modelo, modo), sus conversaciones, su memoria, sus skills,
 * sus trabajos programados y su AGENTS.md; se usa con `mayo --profile <nombre>`
 * (o `MAYO_PROFILE`). Las claves de los proveedores y la cuenta se comparten.
 *
 *   mayo profiles                      los perfiles (y cuál está activo)
 *   mayo profiles create <nombre> [--from <otro>]
 *                                      uno nuevo (copia config y AGENTS.md del principal u otro)
 *   mayo profiles remove <nombre>      lo archiva en profiles/.archive (no se borra)
 */

const profilesDir = () => path.join(baseHome(), "profiles")

export function listProfiles(): string[] {
  try {
    return readdirSync(profilesDir(), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && PROFILE_NAME.test(entry.name))
      .map((entry) => entry.name)
      .sort()
  } catch {
    return []
  }
}

export function profilesCommand(
  args: string[],
  options: {
    from?: string
    out?: (text: string) => void
    err?: (text: string) => void
  } = {}
): number {
  const out = options.out ?? ((text) => process.stdout.write(`${text}\n`))
  const err = options.err ?? ((text) => process.stderr.write(`${text}\n`))
  const [action = "list", name] = args
  const active = activeProfile()

  if (action === "list") {
    out(`${active ? " " : "*"} principal`)
    for (const profile of listProfiles()) {
      out(`${profile === active ? "*" : " "} ${profile}`)
    }
    out("\nUsa uno con: mayo --profile <nombre>   (o MAYO_PROFILE=<nombre>)")
    return 0
  }

  if (!name || !PROFILE_NAME.test(name)) {
    err(
      "El nombre va en minúsculas, números y guiones: mayo profiles create trabajo"
    )
    return 1
  }
  const dir = path.join(profilesDir(), name)

  if (action === "create") {
    if (existsSync(dir)) {
      err(`Ya existe el perfil «${name}».`)
      return 1
    }
    const from = options.from
    if (from && !PROFILE_NAME.test(from)) {
      err(`No conozco el perfil «${from}».`)
      return 1
    }
    const source =
      from && from !== "principal" ? path.join(profilesDir(), from) : baseHome()
    if (from && from !== "principal" && !existsSync(source)) {
      err(`No conozco el perfil «${from}».`)
      return 1
    }
    mkdirSync(dir, { recursive: true })
    // El modelo y las instrucciones sirven de punto de partida; la memoria no.
    for (const file of ["config.json", "AGENTS.md"]) {
      const original = path.join(source, file)
      if (existsSync(original)) copyFileSync(original, path.join(dir, file))
    }
    out(`Listo: mayo --profile ${name}`)
    return 0
  }

  if (action === "remove") {
    if (!existsSync(dir)) {
      err(`No hay un perfil «${name}».`)
      return 1
    }
    if (name === active) {
      err("No puedo archivar el perfil que estás usando.")
      return 1
    }
    const archive = path.join(profilesDir(), ".archive")
    mkdirSync(archive, { recursive: true })
    const target = path.join(archive, `${name}-${Date.now()}`)
    renameSync(dir, target)
    out(`Archivado en ${target}.`)
    return 0
  }

  err("mayo profiles [create <nombre> [--from <otro>] | remove <nombre>]")
  return 1
}
