// Idea de hermes-agent (MIT, © 2025 Nous Research): agent/redact.py

/*
 * Tapa claves y tokens antes de guardar un registro, un error o un resumen:
 * si tiene menos de 18 caracteres se tapa entero; si no, quedan los primeros
 * 6 y los últimos 4.
 */

const SECRET_PATTERNS = [
  // Claves de proveedores con prefijo conocido.
  /\b(sk-[a-z0-9-]{0,12}[A-Za-z0-9_-]{16,}|sk_live_[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[abpr]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{30,}|AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/g,
  // nombre=valor con nombres de secreto.
  /\b((?:api[_-]?key|token|secret|password|passwd|authorization|bearer)\s*[:=]\s*["']?)([^\s"']{8,})/gi
]

export function redact(text: string): string {
  return text
    .replace(SECRET_PATTERNS[0], (match) => mask(match))
    .replace(
      SECRET_PATTERNS[1],
      (_match, prefix: string, value: string) => `${prefix}${mask(value)}`
    )
}

function mask(value: string) {
  if (value.length < 18) return "••••••"
  return `${value.slice(0, 6)}…${value.slice(-4)}`
}
