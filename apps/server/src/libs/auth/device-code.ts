import { createHash, randomBytes, randomInt } from "node:crypto"

/*
 * Los códigos de "entrar a mayo con el navegador": el `deviceCode` es el
 * secreto de la terminal (solo su hash llega a la base de datos) y el
 * `userCode` es lo que la persona ve y compara en la web.
 */

// Sin 0/O, 1/I/L: se leen mal.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

/** "ABCD-EFGH" (40 bits; dura 10 minutos y se puede usar una vez). */
export function newUserCode(): string {
  const pick = () =>
    Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(
      ""
    )
  return `${pick()}-${pick()}`
}

export function newDeviceCode(): string {
  return randomBytes(32).toString("base64url")
}

export function hashDeviceCode(deviceCode: string): string {
  return createHash("sha256").update(deviceCode).digest("hex")
}

/** Lo que escribió la persona → "ABCD-EFGH", o `null` si no es un código. */
export function normalizeUserCode(raw: string): string | null {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, "")
  if (clean.length !== 8) return null
  if ([...clean].some((char) => !ALPHABET.includes(char))) return null
  return `${clean.slice(0, 4)}-${clean.slice(4)}`
}
