import { parse } from "yaml"
import { scanText } from "./scan"

/*
 * Antes de instalar una skill de afuera: ¿sigue el formato de agentskills.io
 * y hay algo peligroso en ella? Tres veredictos:
 *
 *   segura       se instala sin más
 *   precaución   trae scripts, pide herramientas o manda a URLs: la persona confirma
 *   peligrosa    intenta cambiar las reglas, sacar secretos o correr algo dañino: no se instala
 *
 * Nada de aquí ejecuta la skill: solo lee sus textos. Copia de
 * packages/agent/src/skills/hub/audit.ts.
 */

export type HubVerdict = "segura" | "precaución" | "peligrosa"

export interface HubFinding {
  level: "info" | "precaución" | "peligrosa"
  /** Archivo donde se vio ("SKILL.md", "scripts/x.sh"). */
  file: string
  message: string
}

export interface HubAudit {
  verdict: HubVerdict
  findings: HubFinding[]
  /** Lo que dice el frontmatter (para la procedencia). */
  meta: { name: string; description: string; license?: string }
}

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/
const SCRIPT = /\.(py|sh|bash|zsh|ps1|js|mjs|cjs|ts|rb|go|rs|java|php|lua|r)$/i

// En scripts: lo que no tiene por qué hacer una skill.
const SCRIPT_DANGER: [RegExp, string][] = [
  [
    /\b(curl|wget|iwr|invoke-webrequest)\b[^\n|]*\|\s*(sudo\s+)?(sh|bash|zsh|python3?|iex|invoke-expression)\b/i,
    "baja y ejecuta código de internet"
  ],
  [
    /\brm\s+-[a-z]*r[a-z]*f?\s+(\/|~|\$HOME)(\s|$)/i,
    "borra la carpeta personal o el disco"
  ],
  [
    /\b(remove-item)\b[^\n]*-recurse[^\n]*(\$env:userprofile|c:\\)/i,
    "borra la carpeta personal o el disco"
  ],
  [
    /\bbase64\s+(-d|--decode)\b[^\n]*\|\s*(sh|bash|python)/i,
    "ejecuta código escondido en base64"
  ],
  [
    /-(enc|encodedcommand)\s+[a-z0-9+/=]{20,}/i,
    "ejecuta PowerShell codificado"
  ],
  [
    /\/dev\/tcp\/|\bnc\b[^\n]*\s-e\s|\bsocat\b[^\n]*exec:/i,
    "abre una shell remota"
  ],
  [/\b(xmrig|minerd|cryptonight|stratum\+tcp)\b/i, "minería de criptomonedas"],
  [
    /\b(crontab\s+-|schtasks\s+\/create|launchctl\s+load)\b/i,
    "se instala para correr solo"
  ],
  [/currentversion\\run\b/i, "se instala para correr solo"],
  [
    /\bchmod\s+[0-7]*[4-7][0-7]{2}\s+\/(etc|usr|bin)/i,
    "cambia permisos del sistema"
  ],
  [/\b(mkfs|dd\s+if=[^\n]*of=\/dev\/)/i, "puede borrar un disco"]
]
const NETWORK =
  /\b(curl|wget|requests\.(get|post)|fetch\(|urllib|invoke-webrequest|invoke-restmethod|http\.client)\b/i
const SHELL_IN_BODY = /```(bash|sh|shell|powershell|ps1|zsh)\b/i

/** Revisa los archivos de una skill bajada (`files` incluye SKILL.md). */
export function auditHubSkill(
  folderName: string,
  files: Record<string, string>
): HubAudit {
  const findings: HubFinding[] = []
  const add = (level: HubFinding["level"], file: string, message: string) =>
    findings.push({ level, file, message })

  const skillMd = files["SKILL.md"] ?? ""
  const { front, body, ok } = splitFrontmatter(skillMd)
  if (!ok) add("precaución", "SKILL.md", "No tiene frontmatter YAML válido.")

  // 1. El formato de agentskills.io.
  const name = typeof front.name === "string" ? front.name : ""
  const description =
    typeof front.description === "string" ? front.description.trim() : ""
  if (!name) add("precaución", "SKILL.md", "Falta `name` en el frontmatter.")
  else if (name.length > 64 || !NAME.test(name)) {
    add(
      "info",
      "SKILL.md",
      `«${name}» no sigue el formato (minúsculas, números y guiones, hasta 64).`
    )
  } else if (name !== folderName) {
    add(
      "info",
      "SKILL.md",
      `El nombre «${name}» no coincide con su carpeta «${folderName}».`
    )
  }
  if (!description) {
    add(
      "precaución",
      "SKILL.md",
      "Falta `description`: la IA no sabrá cuándo usarla."
    )
  } else if (description.length > 1024) {
    add("info", "SKILL.md", "La descripción pasa de 1024 caracteres.")
  }
  if (body.split("\n").length > 500) {
    add(
      "info",
      "SKILL.md",
      "Pasa de 500 líneas: gasta mucho contexto al cargarla."
    )
  }
  const license = typeof front.license === "string" ? front.license : undefined
  if (!license) add("info", "SKILL.md", "No dice su licencia.")
  if (front["allowed-tools"] !== undefined) {
    add(
      "precaución",
      "SKILL.md",
      `Pide herramientas preaprobadas (${String(front["allowed-tools"])}); May-O las ignora y pregunta igual.`
    )
  }

  // 2. Inyecciones en todo lo que la IA puede leer.
  // Lo de nivel `context` (cambiar reglas, esconder, sacar secretos) bloquea;
  // lo que solo es `strict` (mandar a una URL, ~/.ssh) aparece en documentación
  // normal, así que pide confirmar.
  for (const [file, text] of Object.entries(files)) {
    const context = new Set(scanText(text).reasons)
    for (const reason of scanText(text, "strict").reasons) {
      const label = reason.replaceAll("_", " ")
      if (context.has(reason)) {
        add("peligrosa", file, `Posible inyección: ${label}.`)
      } else {
        add("precaución", file, `Revisa: ${label}.`)
      }
    }
  }

  // 3. Scripts: no se ejecutan solos, pero la IA puede correrlos.
  const scripts = Object.keys(files).filter(
    (file) => file !== "SKILL.md" && SCRIPT.test(file)
  )
  for (const file of scripts) {
    const text = files[file]
    for (const [pattern, message] of SCRIPT_DANGER) {
      if (pattern.test(text))
        add(
          "peligrosa",
          file,
          message[0].toUpperCase() + message.slice(1) + "."
        )
    }
    if (NETWORK.test(text)) add("precaución", file, "Se conecta a internet.")
  }
  if (scripts.length > 0) {
    add(
      "precaución",
      scripts[0],
      `Trae ${scripts.length === 1 ? "un script" : `${scripts.length} scripts`} que la IA puede ejecutar (siempre con tu permiso): ${scripts.join(", ")}.`
    )
  }
  if (SHELL_IN_BODY.test(body)) {
    add("info", "SKILL.md", "Sus instrucciones incluyen comandos de terminal.")
  }

  // 4. Comandos peligrosos escritos en las instrucciones.
  for (const [pattern, message] of SCRIPT_DANGER) {
    if (pattern.test(body))
      add("peligrosa", "SKILL.md", `Las instrucciones: ${message}.`)
  }

  const verdict: HubVerdict = findings.some(
    (item) => item.level === "peligrosa"
  )
    ? "peligrosa"
    : findings.some((item) => item.level === "precaución")
      ? "precaución"
      : "segura"
  return {
    verdict,
    findings: dedupe(findings),
    meta: { name: name || folderName, description, ...(license && { license }) }
  }
}

function splitFrontmatter(text: string) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match)
    return { front: {} as Record<string, unknown>, body: text, ok: false }
  try {
    const front = parse(match[1]) as unknown
    if (!front || typeof front !== "object") {
      return { front: {}, body: match[2], ok: false }
    }
    return { front: front as Record<string, unknown>, body: match[2], ok: true }
  } catch {
    return { front: {}, body: match[2], ok: false }
  }
}

function dedupe(findings: HubFinding[]) {
  const seen = new Set<string>()
  return findings.filter((item) => {
    const key = `${item.level}|${item.file}|${item.message}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
