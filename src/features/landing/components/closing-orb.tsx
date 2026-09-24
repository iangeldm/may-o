"use client"

import { useMotionValue } from "motion/react"
import { Orb } from "@/components/orb"
import { OrbField } from "./hero/orb-field"

/** El orbe del cierre con su campo de puntos (como en el Hero). */
export function ClosingOrb() {
  const spread = useMotionValue(0)

  return (
    <div className="relative">
      <OrbField
        spread={spread}
        className="absolute -inset-[30%] size-[160%]"
      />
      <Orb
        state="idle"
        className="size-[min(60vw,300px)]"
      />
    </div>
  )
}
