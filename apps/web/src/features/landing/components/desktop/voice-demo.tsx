"use client"

import { useRef } from "react"
import { ShieldCheckIcon } from "lucide-react"
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react"
import { Orb } from "@/components/orb"
import { SITE } from "@/config/site"
import { useRevealCount } from "../../hooks/use-demo-progress"
import { DESKTOP_VOICE } from "../../libs/content"

/**
 * «Mayo» en el escritorio: la píldora de abajo oye la orden, y la tarjeta
 * dice qué hará antes de hacerlo. La mueve el scroll.
 */
export function VoiceDemo() {
  const ref = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 0.85", "center 0.45"]
  })
  const heard = useRevealCount(
    scrollYProgress,
    0.05,
    0.6,
    DESKTOP_VOICE.heard.length
  )
  const cardY = useTransform(scrollYProgress, [0.5, 0.8], [16, 0])
  const cardOpacity = useTransform(scrollYProgress, [0.5, 0.75], [0.3, 1])
  const cardBlur = useTransform(scrollYProgress, [0.5, 0.75], [6, 0])
  const cardFilter = useTransform(cardBlur, (blur) => `blur(${blur}px)`)

  const text = reduce
    ? DESKTOP_VOICE.heard
    : DESKTOP_VOICE.heard.slice(0, heard)
  const listening = !reduce && heard > 0 && heard < DESKTOP_VOICE.heard.length

  return (
    <figure
      ref={ref}
      aria-label={`Ejemplo del asistente de voz de ${SITE.brand.name} para escritorio`}
      className="relative overflow-hidden rounded-[28px] bg-background"
    >
      <div
        aria-hidden
        className="flex items-center gap-1.5 px-5 py-4"
      >
        <span className="size-2.5 rounded-full bg-muted-foreground/30" />
        <span className="size-2.5 rounded-full bg-muted-foreground/30" />
        <span className="size-2.5 rounded-full bg-muted-foreground/30" />
        <span className="ml-3 text-xs text-muted-foreground">
          Cualquier app
        </span>
      </div>

      <div className="flex flex-col items-center justify-end gap-4 px-5 pt-6 pb-6 md:pt-14">
        <motion.div
          aria-live="polite"
          style={
            reduce
              ? undefined
              : { y: cardY, opacity: cardOpacity, filter: cardFilter }
          }
          className="w-full max-w-sm rounded-[20px] bg-sidebar p-4 shadow-lg"
        >
          <p className="flex items-center gap-2 text-sm font-medium">
            <ShieldCheckIcon
              aria-hidden
              className="size-4"
            />
            ¿Confirmas?
          </p>
          <ul className="mt-3 flex flex-col gap-1.5 text-sm text-muted-foreground">
            {DESKTOP_VOICE.actions.map((action) => (
              <li
                key={action}
                className="flex gap-2"
              >
                <span
                  aria-hidden
                  className="mt-2 size-1 shrink-0 rounded-full bg-foreground"
                />
                {action}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">
            Responde «sí» o «no», en voz alta.
          </p>
        </motion.div>

        <div className="flex w-full max-w-sm items-center gap-3 rounded-full bg-sidebar py-1.5 pr-5 pl-1.5 shadow-md">
          <Orb
            state={listening ? "listening" : "idle"}
            size={36}
          />
          <p className="min-h-5 text-sm">
            {text || <span className="text-muted-foreground">Di «Mayo»…</span>}
          </p>
        </div>
      </div>

      <figcaption className="px-5 pb-5 text-xs text-muted-foreground">
        Ejemplo del asistente de voz en la app de escritorio.
      </figcaption>
    </figure>
  )
}
