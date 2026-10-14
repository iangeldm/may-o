import type { DoctorCheck, DoctorReport, DoctorStatus } from "../types"

/*
 * Lo puro del diagnóstico (sin Electron, para poder probarlo): ocultar las
 * rutas personales, quedarse con el final del registro y escribir el texto que
 * se copia con «Copiar diagnóstico». Lo usan electron/doctor.ts y la pantalla
 * de fallo de arranque.
 */

const MARK: Record<DoctorStatus, string> = {
  ok: "✔",
  warn: "!",
  fail: "✘",
  info: "·"
}
// Lo que nunca debe ir en un diagnóstico que se pega en un chat o un issue.
const SECRETS: [RegExp, string][] = [
  [/\b(Bearer\s+)[\w.~+/=-]{8,}/gi, "$1[oculto]"],
  [
    /\b(access_token|refresh_token|token|apikey|api_key|key)=[^&\s"']+/gi,
    "$1=[oculto]"
  ],
  [/\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{5,}/g, "[jwt oculto]"],
  [/\b(sk|pk|rk)-[\w-]{16,}/g, "[clave oculta]"]
]

/** Cambia la carpeta personal por `~` y tapa tokens y claves. */
export function redact(text: string, home: string): string {
  let out = text
  if (home) {
    for (const variant of new Set([home, home.replaceAll("\\", "/")])) {
      out = out.split(variant).join("~")
    }
  }
  for (const [pattern, replacement] of SECRETS) {
    out = out.replace(pattern, replacement)
  }
  return out
}

/** Las últimas `lines` líneas no vacías de un registro. */
export function tailLines(text: string, lines: number): string {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .slice(-lines)
    .join("\n")
}

/** El peor estado: decide si el arranque falló o solo hay avisos. */
export function worstStatus(checks: DoctorCheck[]): DoctorStatus {
  if (checks.some((check) => check.status === "fail")) return "fail"
  if (checks.some((check) => check.status === "warn")) return "warn"
  return "ok"
}

/** El texto de «Copiar diagnóstico» (Markdown simple, para un issue o un chat). */
export function formatDoctorReport(report: DoctorReport): string {
  const lines = [
    `## Diagnóstico de May-O ${report.version}`,
    "",
    `- Sistema: ${report.platform}`,
    `- Fecha: ${report.createdAt}`,
    "",
    ...report.checks.map(
      (check) =>
        `${MARK[check.status]} ${check.label}: ${check.detail}` +
        (check.hint && check.status !== "ok" ? ` (${check.hint})` : "")
    )
  ]
  if (report.log) {
    lines.push(
      "",
      "### Registro del servidor local",
      "",
      "```",
      report.log,
      "```"
    )
  }
  return lines.join("\n")
}
