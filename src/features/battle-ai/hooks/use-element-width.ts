"use client"

import { useEffect, useRef, useState } from "react"

/**
 * Ancho actual de un elemento (se actualiza al cambiar de tamaño), nunca
 * menor que `min`. Devuelve la ref que hay que poner en el elemento.
 */
export function useElementWidth<T extends HTMLElement>(
  initial: number,
  min: number
) {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(initial)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(min, entry.contentRect.width))
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [min])

  return { ref, width }
}
