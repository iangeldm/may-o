// Copiado de may-o/src/libs/mcp/url-guard.ts (scripts/sync-shared.mjs). No editar aquí.
/*
 * Guarda de direcciones: el servidor de May-O solo se conecta a servidores
 * públicos por HTTPS. Así una conexión MCP o "leer página" no pueden usarse
 * para llegar a la red interna del servidor (SSRF). Con los modelos locales
 * activados (May-O en tu equipo) se permiten HTTP y direcciones locales.
 */

const BLOCKED_HOSTS = ["localhost", "metadata.google.internal"]

/** `null` si la dirección se puede usar; si no, el motivo en español. */
export function checkUrl(value: string, allowLocal: boolean): string | null {
  if (!URL.canParse(value)) return "La dirección no es válida."
  const url = new URL(value)

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return "La dirección debe empezar con https://."
  }
  if (url.username || url.password) {
    return "No pongas usuario ni contraseña en la dirección."
  }
  if (allowLocal) return null

  if (url.protocol !== "https:") return "La dirección debe usar https://."
  if (isPrivateHost(url.hostname)) {
    return "Solo se permiten servidores públicos (no locales ni internos)."
  }
  return null
}

/** Nombres y direcciones IP que apuntan a la máquina o a una red privada. */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "")

  if (BLOCKED_HOSTS.includes(host)) return true
  if (host.endsWith(".localhost") || host.endsWith(".local")) return true
  if (host.endsWith(".internal")) return true

  if (host.includes(":")) return isPrivateIpv6(host)
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return isPrivateIpv4(host)
  // Un número suelto ("2130706433") también es una IP.
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) return true
  return false
}

/** 10/8, 127/8, 169.254/16 (metadata), 172.16/12, 192.168/16, 100.64/10, 0/8. */
function isPrivateIpv4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number)
  if (a === 10 || a === 127 || a === 0) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  return a >= 224
}

/** ::1, ::, fc00::/7 (privadas), fe80::/10 (enlace) y IPv4 mapeadas. */
function isPrivateIpv6(ip: string): boolean {
  const host = ip.toLowerCase()
  if (host === "::1" || host === "::") return true
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(host)
  if (mapped) return isPrivateIpv4(mapped[1])
  return /^f[cd]/.test(host) || /^fe[89ab]/.test(host)
}
