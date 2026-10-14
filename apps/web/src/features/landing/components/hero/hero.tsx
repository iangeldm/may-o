"use client"

import { useRef, useState } from "react"
import { motion, useScroll, useTransform } from "motion/react"
import { Orb } from "@/components/orb"
import { SITE } from "@/config/site"
import { ChatCta } from "../chat-cta"
import { OrbField } from "./orb-field"

const EASE = [0.16, 1, 0.3, 1] as const

/** Primer pantallazo: el orbe grande con su campo de puntos, la promesa y la acción. */
export function Hero() {
  const ref = useRef<HTMLElement>(null)
  const [listening, setListening] = useState(false)

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"]
  })
  const orbScale = useTransform(scrollYProgress, [0, 1], [1, 0.72])
  const orbY = useTransform(scrollYProgress, [0, 1], [0, 140])
  const spread = useTransform(scrollYProgress, [0, 0.8], [0, 1])
  const copyY = useTransform(scrollYProgress, [0, 1], [0, -60])

  return (
    <section
      ref={ref}
      aria-labelledby="hero-title"
      className="relative overflow-hidden"
    >
      <div className="mx-auto flex max-w-6xl flex-col items-center px-4 pb-20 md:px-6 md:pb-28">
        <motion.div
          style={{ scale: orbScale, y: orbY }}
          className="relative"
          onPointerEnter={() => setListening(true)}
          onPointerLeave={() => setListening(false)}
        >
          <OrbField
            spread={spread}
            className="absolute -inset-[30%] size-[160%]"
          />
          <Orb
            state={listening ? "listening" : "idle"}
            className="size-[min(92vw,500px)]"
          />
        </motion.div>

        <motion.div
          style={{ y: copyY }}
          className="relative -mt-[min(14vw,72px)] flex flex-col items-center text-center"
        >
          <motion.h1
            id="hero-title"
            initial={{ y: 18, filter: "blur(10px)" }}
            animate={{ y: 0, filter: "blur(0px)" }}
            transition={{ duration: 1.1, ease: EASE }}
            className="max-w-4xl font-heading [font-feature-settings:'kern'] text-5xl leading-[1.02] font-semibold tracking-[-0.01em] text-balance [font-kerning:normal] sm:text-6xl md:text-7xl"
          >
            Tu asistente de IA, <br className="hidden sm:block" />a una palabra.
          </motion.h1>

          <motion.p
            initial={{ y: 14, filter: "blur(8px)" }}
            animate={{ y: 0, filter: "blur(0px)" }}
            transition={{ duration: 1.1, delay: 0.12, ease: EASE }}
            className="mt-6 max-w-xl text-lg text-balance text-muted-foreground md:text-xl"
          >
            Pregúntale, pídele cosas o simplemente háblale.{" "}
            <span className="whitespace-nowrap">{SITE.brand.name}</span> reúne
            los modelos de IA que ya conoces, gratis para empezar, en un chat
            que también te escucha.
          </motion.p>

          <motion.div
            initial={{ y: 10, filter: "blur(6px)" }}
            animate={{ y: 0, filter: "blur(0px)" }}
            transition={{ duration: 1.1, delay: 0.22, ease: EASE }}
            className="mt-9 flex flex-col items-center gap-3 sm:flex-row"
          >
            <ChatCta />
            <a
              href="#como-funciona"
              className="inline-flex h-12 items-center rounded-full px-6 text-base font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              Ver cómo funciona
            </a>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}
