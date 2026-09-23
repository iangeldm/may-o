"use client"

import type { ReactNode } from "react"
import { motion } from "motion/react"
import { MOMENTS } from "../../libs/content"
import {
  AskPreview,
  EffortPreview,
  FilePreview,
  UsagePreview,
  VoicePreview
} from "./moment-previews"

// Una pieza de la app por momento, en el orden de MOMENTS.
const PREVIEWS: ReactNode[] = [
  <AskPreview key="ask" />,
  <FilePreview key="file" />,
  <EffortPreview key="effort" />,
  <VoicePreview key="voice" />,
  <UsagePreview key="usage" />
]

const EASE = [0.16, 1, 0.3, 1] as const

/** "Tu día": lo que ya puedes hacer, cada momento con su pieza real de la app. */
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
            Un asistente para todo el día.
          </h2>
          <p className="mt-5 text-muted-foreground md:text-lg">
            La idea es sencilla: tener a mano algo como el Jarvis de las
            películas, pero para tu día real. Consultar, escribir, entender y
            conversar, sin cambiar de app.
          </p>
        </div>

        <ol className="mt-16 flex flex-col">
          {MOMENTS.map((moment, index) => (
            <motion.li
              key={moment.time}
              initial={{ y: 28, opacity: 0.35, filter: "blur(6px)" }}
              whileInView={{ y: 0, opacity: 1, filter: "blur(0px)" }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.9, ease: EASE }}
              className="grid gap-6 border-t border-border py-10 *:min-w-0 md:grid-cols-[120px_minmax(0,1fr)_minmax(0,1.1fr)] md:gap-10"
            >
              <time className="font-heading text-2xl font-semibold text-muted-foreground tabular-nums md:text-3xl">
                {moment.time}
              </time>
              <div>
                <h3 className="text-xl font-semibold tracking-tight">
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
                {PREVIEWS[index]}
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
