// El orbe de May-O en plano (círculo con degradado) para los íconos y la imagen OG.

const BLUES = {
  light: "#bccbff",
  main: "#5b7ff5",
  body: "#19288f",
  deep: "#0b1450"
}

export function BrandOrb({ size }: { size: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        backgroundImage: `radial-gradient(circle at 35% 30%, ${BLUES.light} 0%, ${BLUES.main} 30%, ${BLUES.body} 70%, ${BLUES.deep} 100%)`,
        boxShadow: `0 0 ${Math.round(size / 3)}px ${BLUES.main}`
      }}
    />
  )
}
