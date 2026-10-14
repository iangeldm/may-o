import { globalShortcut } from "electron"

/*
 * Un atajo global que se puede cambiar desde Configuración. Si la persona no
 * eligió uno (""), se usa el primero libre de la lista; si eligió uno que otra
 * app ya usa, se queda el anterior y se avisa.
 */

export interface Hotkey {
  /** El que está registrado ("" si ninguno). */
  current: () => string
  /** `false` si no se pudo (otra app lo usa o no es válido). */
  set: (accelerator: string) => boolean
}

export function createHotkey(
  defaults: string[],
  chosen: string,
  handler: () => void
): Hotkey {
  let current = ""

  function register(key: string) {
    try {
      return globalShortcut.register(key, handler)
    } catch {
      return false
    }
  }

  function registerDefault() {
    current = defaults.find(register) ?? ""
    return true
  }

  if (!chosen || !register(chosen)) registerDefault()
  else current = chosen

  return {
    current: () => current,
    set(accelerator) {
      if (accelerator === current) return true
      const previous = current
      if (previous) globalShortcut.unregister(previous)
      if (!accelerator) return registerDefault()
      if (register(accelerator)) {
        current = accelerator
        return true
      }
      // Otra app lo tiene: vuelve el de antes.
      if (previous) register(previous)
      current = previous
      return false
    }
  }
}
