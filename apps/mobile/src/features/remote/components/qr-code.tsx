import { useMemo } from "react"
import Svg, { Path, Rect } from "react-native-svg"
import { encode } from "uqr"

/**
 * Un QR (uqr + react-native-svg). Siempre negro sobre blanco, también en el
 * tema oscuro: los lectores de QR esperan ese contraste.
 */
export function QrCode({
  value,
  label,
  size = 176
}: {
  value: string
  label: string
  size?: number
}) {
  const qr = useMemo(() => {
    const { data } = encode(value, { ecc: "M", border: 2 })
    return {
      modules: data.length,
      d: data
        .flatMap((row, y) =>
          row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))
        )
        .join("")
    }
  }, [value])

  return (
    <Svg
      accessibilityRole="image"
      accessibilityLabel={label}
      width={size}
      height={size}
      viewBox={`0 0 ${qr.modules} ${qr.modules}`}
    >
      <Rect
        width={qr.modules}
        height={qr.modules}
        fill="#fff"
      />
      <Path
        d={qr.d}
        fill="#000"
      />
    </Svg>
  )
}
