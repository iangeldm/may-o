// Lista inspirada en hermes-agent (MIT, © 2025 Nous Research): tools/approval_detection.py

/*
 * Lo que el agente nunca hace, ni en modo Auto ni con "Sí, siempre": no se
 * pregunta, se niega. Formatear discos, borrar la raíz o Windows, apagar
 * Defender, mandar variables de entorno a internet, tocar ~/.ssh o los datos
 * de May-O.
 */

const HARDLINE: [RegExp, string][] = [
  [
    /\b(format(-volume)?|clear-disk|initialize-disk|diskpart|remove-partition)\b/i,
    "formatear o borrar discos"
  ],
  [
    /\brm\s+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r)[a-z]*\s+(\/|~|\/\*|[a-z]:\\?)(\s|$)/i,
    "borrar la raíz o tu carpeta personal"
  ],
  [
    /\b(remove-item|ri|rm|del|rd|rmdir|erase)\b[^\n|;]*\s["']?([a-z]:\\?|\\|\/|~|\$env:(userprofile|systemdrive)|%userprofile%)["']?\s*(-|$|;|\|)/i,
    "borrar la raíz de un disco o tu carpeta personal"
  ],
  [
    /\b(remove-item|ri|rm|del|rd|rmdir|erase)\b[^\n]*\\windows(\\system32)?\b/i,
    "borrar Windows"
  ],
  [
    /\b(set-mppreference|disable-mppreference)\b[^\n]*(disable|exclusion)/i,
    "apagar o eludir Windows Defender"
  ],
  [/\bbcdedit\b|\bbootrec\b/i, "cambiar el arranque del equipo"],
  [/\bvssadmin\s+delete\b|\bwbadmin\s+delete\b/i, "borrar copias de seguridad"],
  [
    /\b(curl|wget|invoke-webrequest|iwr|invoke-restmethod|irm)\b[^\n]*(\$env:|\$\{?[a-z_]*(key|token|secret|password)|%[a-z_]*(key|token|secret)%|get-childitem\s+env:|\bprintenv\b|\benv\b\s*\|)/i,
    "enviar variables de entorno o claves a internet"
  ],
  [
    /(>|out-file|set-content|add-content|tee|copy-item|move-item)[^\n]*[\\/]\.ssh[\\/]/i,
    "escribir en la carpeta .ssh"
  ],
  [/authorized_keys/i, "tocar las llaves SSH autorizadas"],
  [
    /may-o-desktop[\\/](\.env|desktop\.json|work[\\/][^\\/]+[\\/]mayo\.db)/i,
    "cambiar los datos de May-O"
  ],
  [/:\(\)\s*\{\s*:\|:&\s*\};:/, "bomba de procesos"]
]

/** `null` si se puede; si no, el motivo en palabras de persona. */
export function hardlineReason(command: string): string | null {
  for (const [pattern, reason] of HARDLINE) {
    if (pattern.test(command)) return reason
  }
  return null
}

/** Rutas donde nunca se escribe (aunque estén dentro de la carpeta). */
export function isHardlinePath(target: string): boolean {
  const normalized = target.replaceAll("/", "\\").toLowerCase()
  return (
    /\\\.ssh(\\|$)/.test(normalized) ||
    /\\may-o-desktop\\(desktop\.json|\.env)$/.test(normalized) ||
    /\\may-o-desktop\\work\\[^\\]+\\mayo\.db/.test(normalized)
  )
}
