import { useEffect, useState } from "react"
import {
  AccessibilityInfo,
  Keyboard,
  Platform,
  type PressableAndroidRippleConfig,
  useWindowDimensions
} from "react-native"
import { LAYOUT } from "./tokens"

/*
 * Lo que cambia del teléfono a la web y al escritorio. La app es la misma; en
 * un teléfono (iOS o Android) los toques son más grandes, el texto un punto
 * más grande y cada sistema conserva lo suyo (onda al tocar en Android, hojas
 * que suben en los dos).
 */

/** iOS o Android (no la web ni el escritorio). */
export const IS_PHONE_OS = Platform.OS === "ios" || Platform.OS === "android"

/**
 * El alto mínimo de algo que se toca: 44pt en iOS (HIG), 48dp en Android
 * (Material). En la web y el escritorio, con mouse, 36.
 */
export const TOUCH =
  Platform.OS === "ios" ? 44 : Platform.OS === "android" ? 48 : 36

/** Ventana angosta (teléfono en vertical): hojas, pantallas completas, menú encima. */
export function useCompact(): boolean {
  const { width } = useWindowDimensions()
  return width < LAYOUT.md
}

/** "Reducir movimiento" del sistema: las animaciones pasan a fundidos o cortes. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    let alive = true
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => alive && setReduced(value))
      .catch(() => {})
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduced
    )
    return () => {
      alive = false
      subscription.remove()
    }
  }, [])

  return reduced
}

/** El teclado está abierto (para no sumar el borde inferior del sistema). */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => setOpen(true)
    )
    const hide = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setOpen(false)
    )
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])

  return open
}

/**
 * La onda de Material al tocar (solo Android; en iOS el lavado de `pressed`).
 * `borderless` para botones de ícono redondos.
 */
export function ripple(
  color: string,
  borderless = false
): PressableAndroidRippleConfig | undefined {
  return Platform.OS === "android" ? { color, borderless } : undefined
}

/**
 * El comportamiento de KeyboardAvoidingView. Android dibuja de borde a borde
 * (Expo SDK 54+): la ventana ya no se encoge con el teclado, así que también
 * necesita "padding".
 */
export const KEYBOARD_BEHAVIOR = IS_PHONE_OS ? "padding" : undefined
