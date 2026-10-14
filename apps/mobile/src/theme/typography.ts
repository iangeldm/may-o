import { Platform, type TextStyle } from "react-native"
import { FONTS } from "./fonts"

export { FONTS }

type Weight = 400 | 500 | 600 | 700

/** La familia de Funnel Sans para ese peso. */
export function sans(weight: Weight = 400): string {
  if (weight >= 700) return FONTS.bold
  if (weight >= 600) return FONTS.semibold
  if (weight >= 500) return FONTS.medium
  return FONTS.regular
}

// En el teléfono el texto va un punto más grande (cuerpo de 17 como iOS y
// Material): se lee a un brazo de distancia, no a 60 cm de una pantalla.
const PHONE = Platform.OS === "ios" || Platform.OS === "android"

/**
 * La escala de DESIGN.md, con su versión de teléfono. `lineHeight` en px (RN
 * no acepta proporciones); crece con el tamaño de texto del sistema.
 */
export const TYPE = {
  /** Saludo del chat vacío: 30px, 48px desde `md`. */
  display: {
    fontFamily: FONTS.display,
    fontSize: 30,
    lineHeight: 34.5,
    letterSpacing: -0.75
  },
  displayWide: {
    fontFamily: FONTS.display,
    fontSize: 48,
    lineHeight: 55,
    letterSpacing: -1.2
  },
  /** Títulos del acceso (36px). */
  authTitle: {
    fontFamily: FONTS.display,
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: -0.9
  },
  /** Título de un diálogo (o de una hoja en el teléfono). */
  dialogTitle: {
    fontFamily: FONTS.display,
    fontSize: PHONE ? 20 : 18,
    lineHeight: PHONE ? 26 : 24,
    letterSpacing: -0.2
  },
  /** Título de una pantalla del teléfono (Configuración y sus secciones). */
  screenTitle: {
    fontFamily: FONTS.display,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.6
  },
  /** "May-O" arriba del sidebar. */
  wordmark: {
    fontFamily: FONTS.display,
    fontSize: 20,
    lineHeight: 28,
    letterSpacing: -0.5
  },
  body: {
    fontFamily: FONTS.regular,
    fontSize: PHONE ? 17 : 16,
    lineHeight: PHONE ? 25 : 24
  },
  /** Las respuestas en Markdown. */
  reading: {
    fontFamily: FONTS.regular,
    fontSize: PHONE ? 17 : 16,
    lineHeight: PHONE ? 27 : 26
  },
  /** `text-sm`. */
  small: {
    fontFamily: FONTS.regular,
    fontSize: PHONE ? 15 : 14,
    lineHeight: PHONE ? 21 : 20
  },
  label: {
    fontFamily: FONTS.medium,
    fontSize: PHONE ? 15 : 14,
    lineHeight: PHONE ? 21 : 20
  },
  /** `text-xs font-medium`, en grafito. */
  caption: {
    fontFamily: FONTS.medium,
    fontSize: PHONE ? 13 : 12,
    lineHeight: PHONE ? 18 : 16
  },
  xs: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 16
  },
  code: { fontFamily: FONTS.mono, fontSize: 13, lineHeight: 22 }
} satisfies Record<string, TextStyle>
