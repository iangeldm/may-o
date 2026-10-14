"use client"

import type { ReactNode } from "react"
import { motion } from "motion/react"
import { MOMENTS, type MomentId } from "../../libs/content"
import {
  ArtifactPreview,
  ImportPreview,
  MemoryPreview,
  SpendPreview,
  VersionsPreview,
  VoicePreview
} from "./moment-previews"

// Una pieza de la app por momento.
const PREVIEWS: Record<MomentId, ReactNode> = {
  artifacts: <ArtifactPreview />,
  versions: <VersionsPreview />,
  voice: <VoicePreview />,
  memory: <MemoryPreview />,
  import: <ImportPreview />,
  spend: <SpendPreview />
}

const EASE = [0.16, 1, 0.3, 1] as const

/** Lo que no se espera de un chat, cada cosa con su pieza real de la app. */
export function DailySection() {
  return (
    <section
      id="tu-dia"
      aria-labelledby="daily-title"
      className="scroll-mt-24 bg-sidebar"
    >
      <div className="mx-auto max-w-6xl px-4 py-24 md:px-6 md:py-32">
        <div className="max-w-2xl">
          <h2
            id="daily-title"
            className="font-heading text-4xl leading-[1.05] font-semibold tracking-[-0.02em] text-balance md:text-5xl"
          >
            Hace más de lo que esperas de un chat.
          </h2>
          <p className="mt-5 text-muted-foreground md:text-lg">
            Preguntarle, mandarle un PDF o hacerlo pensar más ya lo das por
            hecho. Esto es lo que lo vuelve tu asistente y no uno más.
          </p>
        </div>

        <ol className="mt-16 flex flex-col">
          {MOMENTS.map((moment) => (
            <motion.li
              key={moment.id}
              initial={{ y: 28, opacity: 0.35, filter: "blur(6px)" }}
              whileInView={{ y: 0, opacity: 1, filter: "blur(0px)" }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.9, ease: EASE }}
              className="grid gap-6 border-t border-border py-10 *:min-w-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:items-center md:gap-12"
            >
              <div>
                <h3 className="text-xl font-semibold tracking-tight md:text-2xl">
                  {moment.title}
                </h3>
                <p className="mt-2 max-w-sm text-muted-foreground">
                  {moment.text}
                </p>
              </div>
              <div
                aria-hidden
                className="rounded-[20px] bg-background p-5"
              >
                {PREVIEWS[moment.id]}
              </div>
            </motion.li>
          ))}
        </ol>
        <p className="mt-2 text-xs text-muted-foreground">
          Ejemplos ilustrativos con piezas reales de la app.
        </p>
      </div>
    </section>
  )
}
