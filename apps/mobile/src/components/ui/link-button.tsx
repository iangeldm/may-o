import type { ComponentProps } from "react"
import { type GestureResponderEvent, Pressable } from "react-native"
import { type Href, router } from "expo-router"

/*
 * Un enlace con la forma de un botón: un Pressable que navega. En vez de
 * `<Link asChild><Pressable style={({ pressed }) => …}>`: el Slot de Link no
 * sabe mezclar un `style` que es función y lo descarta (la fila queda sin
 * alto, sin padding y con el ícono encima del texto).
 */

type LinkButtonProps = ComponentProps<typeof Pressable> & {
  href: string | Href
  /** Reemplaza la pantalla actual en vez de sumarse al historial. */
  replace?: boolean
}

export function LinkButton({
  href,
  replace,
  onPress,
  ...props
}: LinkButtonProps) {
  function press(event: GestureResponderEvent) {
    onPress?.(event)
    if (replace) router.replace(href as Href)
    else router.navigate(href as Href)
  }

  return (
    <Pressable
      accessibilityRole="link"
      {...props}
      onPress={press}
    />
  )
}
