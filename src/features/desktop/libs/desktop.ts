import type { MayoDesktop } from "../types"

/** El puente con Electron, o `null` en un navegador (y en el servidor). */
export function getDesktop(): MayoDesktop | null {
  if (typeof window === "undefined") return null
  return window.mayoDesktop ?? null
}

/*
 * Corre antes de pintar (en <head>): marca <html> con el sistema y el material
 * para que el CSS dibuje la barra de título y Mica sin un parpadeo ni un
 * desajuste al hidratar (`desktop:`, `win:`, `mac:`, `mica:` en globals.css).
 */
export const DESKTOP_SCRIPT = `(function(){var d=window.mayoDesktop;if(!d)return;var r=document.documentElement;r.dataset.desktop=d.platform;r.dataset.material=d.material})()`

/**
 * Abre el navegador de Mayo para iniciar sesión a mano. Si la ventana corre
 * con un preload viejo (Electron sin reiniciar), lo dice en vez de romperse.
 */
export async function openMayoBrowser(
  url?: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const desktop = getDesktop()
  if (typeof desktop?.openBrowser !== "function") {
    return {
      ok: false,
      error: "Reinicia May-O para usar el navegador de Mayo."
    }
  }
  return desktop.openBrowser(url)
}
