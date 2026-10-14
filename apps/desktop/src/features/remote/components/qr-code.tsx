import { useMemo } from "react"
import { encode } from "uqr"

/**
 * Un QR en SVG (uqr, sin dependencias). Siempre negro sobre blanco, también
 * en el tema oscuro: los lectores de QR esperan ese contraste.
 */
export function QrCode({ value, label }: { value: string; label: string }) {
  const path = useMemo(() => {
    const { data } = encode(value, { ecc: "M", border: 2 })
    return {
      size: data.length,
      d: data
        .flatMap((row, y) =>
          row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))
        )
        .join("")
    }
  }, [value])

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${path.size} ${path.size}`}
      shapeRendering="crispEdges"
      className="size-44 rounded-lg bg-white"
    >
      <path
        d={path.d}
        fill="#000"
      />
    </svg>
  )
}
