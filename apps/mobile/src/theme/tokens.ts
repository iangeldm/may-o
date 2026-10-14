/*
 * Los tokens de diseño de la web (may-o/src/styles/globals.css y DESIGN.md),
 * transcritos para React Native. Si cambian allá, se cambian aquí.
 *
 * Paleta: solo blanco, negro y un gris. Las zonas se separan por tono (papel,
 * estante, lavado), no por líneas ni sombras.
 */

export interface Palette {
  /** Paper: el fondo de la página. */
  background: string
  /** Ink: texto y botones principales. */
  foreground: string
  /** Wash: mensaje de la persona, hover, fila activa. */
  muted: string
  /** Graphite: texto secundario (AA en ambos modos). */
  mutedForeground: string
  /** Hairline: casi no se usa. */
  border: string
  /** Shelf: sidebar, cuadro de texto, bloques de código. */
  sidebar: string
  /** Menús y diálogos (en oscuro, un tono arriba del papel). */
  popover: string
  destructive: string
  warning: string
  success: string
  info: string
  /** Solo para datos (la gráfica de la batalla). */
  series: readonly string[]
  /** El orbe: el único elemento de marca con color. */
  orb: { main: string; body: string; veins: string }
}

export const LIGHT: Palette = {
  background: "#ffffff",
  foreground: "#0a0a0a",
  muted: "#f3f3f3",
  mutedForeground: "#5c5c5c",
  border: "#e2e2e2",
  sidebar: "#f6f6f6",
  popover: "#ffffff",
  destructive: "#c42b1c",
  warning: "#9a5b00",
  success: "#17803d",
  info: "#1f5fd1",
  series: [
    "#2a78d6",
    "#eb6834",
    "#1baf7a",
    "#eda100",
    "#e87ba4",
    "#008300",
    "#4a3aa7",
    "#e34948"
  ],
  orb: { main: "#5b7ff5", body: "#3450d8", veins: "#bccbff" }
}

export const DARK: Palette = {
  background: "#0b0b0b",
  foreground: "#f2f2f2",
  muted: "#1a1a1a",
  mutedForeground: "#a3a3a3",
  border: "#2a2a2a",
  sidebar: "#121212",
  popover: "#161616",
  destructive: "#ff8a80",
  warning: "#f3c057",
  success: "#6fd39a",
  info: "#8ab4ff",
  series: [
    "#3987e5",
    "#d95926",
    "#199e70",
    "#c98500",
    "#d55181",
    "#008300",
    "#9085e9",
    "#e66767"
  ],
  orb: { main: "#5b7ff5", body: "#19288f", veins: "#87a3ff" }
}

/** `--radius: 0.75rem` y sus pasos (sm, md, lg, xl, 2xl, marco y redondo). */
export const RADIUS = {
  sm: 6,
  md: 9,
  lg: 12,
  xl: 16,
  "2xl": 20,
  frame: 28,
  full: 999
} as const

/** Los tamaños fijos del marco. */
export const LAYOUT = {
  /** Desde aquí el sidebar es una columna fija (Tailwind `md`). */
  md: 768,
  /** Desde aquí el acceso muestra el panel de May-O (Tailwind `lg`). */
  lg: 1024,
  sidebarWidth: 288,
  topBarHeight: 56,
  /** La columna del chat (`max-w-3xl`) y del estado vacío (`max-w-2xl`). */
  chatWidth: 768,
  emptyWidth: 672
} as const

/** "Float": la única sombra (cuadro de texto y botón de ir al final). */
export const FLOAT_SHADOW = {
  shadowColor: "#000",
  shadowOpacity: 0.1,
  shadowRadius: 3,
  shadowOffset: { width: 0, height: 1 },
  elevation: 2
} as const

/** Menús y diálogos. */
export const OVERLAY_SHADOW = {
  shadowColor: "#000",
  shadowOpacity: 0.12,
  shadowRadius: 15,
  shadowOffset: { width: 0, height: 10 },
  elevation: 8
} as const

/** Un color con transparencia: `alpha("#c42b1c", 0.1)` → los avisos tintados. */
export function alpha(hex: string, opacity: number): string {
  const value = Math.round(Math.min(1, Math.max(0, opacity)) * 255)
  return `${hex}${value.toString(16).padStart(2, "0")}`
}
