// Lista inspirada en hermes-agent (MIT, © 2025 Nous Research): tools/approval_detection.py
/*
 * Lo que el agente nunca hace, ni en modo Auto ni con "Sí, siempre": no se
 * pregunta, se niega. Formatear discos, borrar la raíz o Windows, apagar
 * Defender, mandar variables de entorno a internet, tocar ~/.ssh o los datos
 * de May-O.
 */
import { encodedPayloads } from "./command-split"

/** <userData> en un comando: %APPDATA%\May-O, ~/Library/Application Support/May-O, ~/.config/May-O. */
const MAYO_DATA_IN_COMMAND =
  /(appdata[\\/]+roaming|\$env:appdata|\$\{env:appdata\}|%appdata%|application\\?\s+support|\.config)[\\/]+["']?may-o(-desktop)?(["'\\/\s]|$)/i

/** Lo mismo en una ruta ya resuelta (con `\`, en minúsculas). */
const MAYO_DATA_PATH =
  /\\(appdata\\roaming|library\\application support|\.config)\\may-o(-desktop)?(\\|$)/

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
    /may-o(-desktop)?[\\/](\.env|desktop\.json|work[\\/][^\\/]+[\\/]mayo\.db)/i,
    "tocar los datos de May-O"
  ],
  /*
   * La carpeta de datos de May-O (Electron `userData`): instalada se llama
   * «May-O» (productName) y en desarrollo «may-o-desktop». Ahí están la
   * sesión (Cookies), los ajustes y las conversaciones: ni leer ni escribir.
   */
  [MAYO_DATA_IN_COMMAND, "tocar los datos de May-O"],
  [/:\(\)\s*\{\s*:\|:&\s*\};:/, "bomba de procesos"]
]

/** `null` si se puede; si no, el motivo en palabras de persona. */
export function hardlineReason(command: string): string | null {
  // Lo que va en base64 (`-EncodedCommand`) también se revisa.
  for (const text of [command, ...encodedPayloads(command)]) {
    for (const [pattern, reason] of HARDLINE) {
      if (pattern.test(text)) return reason
    }
  }
  return null
}

/*
 * Rutas que nunca se leen: los datos de May-O (sesión, ajustes, la base de
 * datos), salvo las salidas largas que el propio agente guardó para releer.
 */
export function isHardlineReadPath(target: string): boolean {
  const normalized = target.replaceAll("/", "\\").toLowerCase()
  return MAYO_DATA_PATH.test(normalized) && !isAgentSpill(normalized)
}

/** <userData>\work\<persona>\spill\…: lo escribe truncate.ts para que el modelo lo relea. */
export function isAgentSpill(target: string): boolean {
  return /\\may-o(-desktop)?\\work\\[^\\]+\\spill\\[^\\]+$/.test(
    target.replaceAll("/", "\\").toLowerCase()
  )
}

/** Rutas donde nunca se escribe (aunque estén dentro de la carpeta). */
export function isHardlinePath(target: string): boolean {
  const normalized = target.replaceAll("/", "\\").toLowerCase()
  return (
    /\\\.ssh(\\|$)/.test(normalized) ||
    MAYO_DATA_PATH.test(normalized) ||
    /\\may-o(-desktop)?\\(desktop\.json|\.env)$/.test(normalized) ||
    /\\may-o(-desktop)?\\work\\[^\\]+\\mayo\.db/.test(normalized)
  )
}
