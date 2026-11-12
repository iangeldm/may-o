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

/**
 * 0/8, 10/8, 100.64/10, 127/8, 169.254/16 (metadata), 172.16/12, 192.0.0/24,
 * 192.0.2/24, 192.168/16, 198.18/15, 198.51.100/24, 203.0.113/24 y de 224 en
 * adelante. Una IP que no se entiende cuenta como privada.
 */
function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number)
  if (parts.length !== 4 || parts.some((n) => !(n >= 0 && n <= 255))) {
    return true
  }
  const [a, b, c] = parts
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true
  if (a === 192 && b === 168) return true
  if (a === 198 && (b === 18 || b === 19)) return true
  if (a === 198 && b === 51 && c === 100) return true
  return a === 203 && b === 0 && c === 113
}

/**
 * ::, ::1, las que llevan una IPv4 adentro (mapeadas ::ffff:0:0/96,
 * compatibles ::/96, NAT64 64:ff9b::/96 y 64:ff9b:1::/48, 6to4 2002::/16)
 * según esa IPv4, Teredo 2001::/32, documentación 2001:db8::/32, privadas
 * fc00::/7, de enlace fe80::/10, de sitio fec0::/10 y multicast ff00::/8.
 */
function isPrivateIpv6(ip: string): boolean {
  const groups = ipv6Groups(ip)
  if (!groups) return true
  const [g0, g1, g2, , , g5, g6, g7] = groups
  const v4 = (high: number, low: number) =>
    `${high >> 8}.${high & 0xff}.${low >> 8}.${low & 0xff}`

  if (groups.slice(0, 6).every((group) => group === 0)) return true
  if (groups.slice(0, 5).every((group) => group === 0) && g5 === 0xffff) {
    return isPrivateIpv4(v4(g6, g7))
  }
  if (g0 === 0x64 && g1 === 0xff9b) return isPrivateIpv4(v4(g6, g7))
  if (g0 === 0x2002) return isPrivateIpv4(v4(g1, g2))
  if (g0 === 0x2001 && (g1 === 0 || g1 === 0xdb8)) return true
  return (g0 & 0xfe00) === 0xfc00 || (g0 & 0xffc0) >= 0xfe80
}

/** Los 8 grupos de una IPv6 (con "::" y una IPv4 al final), o `null`. */
function ipv6Groups(ip: string): number[] | null {
  let host = ip.replace(/%.*$/, "")
  const dotted = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(host)
  if (dotted) {
    const [a, b, c, d] = dotted.slice(1).map(Number)
    if ([a, b, c, d].some((n) => n > 255)) return null
    host = `${host.slice(0, dotted.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`
  }

  const halves = host.split("::")
  if (halves.length > 2) return null
  const parse = (text: string) =>
    text
      ? text
          .split(":")
          .map((group) =>
            /^[0-9a-f]{1,4}$/.test(group) ? parseInt(group, 16) : NaN
          )
      : []
  const head = parse(halves[0])
  const tail = halves.length === 2 ? parse(halves[1]) : []
  const missing = 8 - head.length - tail.length
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null

  const groups = [...head, ...Array<number>(missing).fill(0), ...tail]
  return groups.some(Number.isNaN) ? null : groups
}
