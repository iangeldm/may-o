"use client"

import { ArrowUpRightIcon } from "lucide-react"
import { motion } from "motion/react"
import { SITE } from "@/config/site"
import { cn } from "@/libs/utils"
import {
  TERMINAL_ANSWER,
  TERMINAL_MODES,
  TERMINAL_PROMPT,
  TERMINAL_SESSION
} from "../libs/content"
import { SectionTitle } from "./section-title"

const EASE = [0.16, 1, 0.3, 1] as const

const META_TONE = {
  step: "text-muted-foreground",
  fail: "text-destructive",
  edit: "text-muted-foreground",
  ok: "text-success"
} as const

/** `mayo`: el mismo motor de Work, en la terminal y en tu servidor. */
export function TerminalSection() {
  return (
    <section
      id="terminal"
      aria-labelledby="terminal-title"
      className="mx-auto max-w-6xl scroll-mt-24 px-4 py-24 md:px-6 md:py-32"
    >
      <SectionTitle
        id="terminal-title"
        title={
          <>
            Conoce{" "}
            <span className="inline-flex -translate-y-[0.08em] items-center gap-[0.3em] rounded-[0.4em] bg-sidebar px-[0.35em] py-[0.08em] align-middle font-mono text-[0.72em] font-medium tracking-tight">
              <span
                aria-hidden
                className="text-muted-foreground"
              >
                ❯
              </span>
              mayo
            </span>
            , el agente en tu terminal.
          </>
        }
      >
        El mismo motor de Work, sin ventanas: trabaja en tu carpeta o en tus
        scripts, con el modelo que tú elijas.
      </SectionTitle>

      <div className="mt-16 grid gap-12 *:min-w-0 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center">
        <TerminalDemo />

        <div>
          <ul className="flex flex-col">
            {TERMINAL_MODES.map((mode) => (
              <li
                key={mode.command}
                className="border-t border-border py-6 first:border-t-0 first:pt-0"
              >
                <code className="inline-block max-w-full truncate rounded-lg bg-sidebar px-2.5 py-1 font-mono text-xs">
                  {mode.command}
                </code>
                <h3 className="mt-3 text-xl font-semibold tracking-tight">
                  {mode.title}
                </h3>
                <p className="mt-2 text-muted-foreground">{mode.text}</p>
              </li>
            ))}
          </ul>
          <a
            href={`${SITE.site.repository}/tree/main/apps/cli#readme`}
            target="_blank"
            rel="noreferrer"
            className="group mt-2 -ml-4 inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors hover:bg-muted"
          >
            Cómo instalarlo
            <ArrowUpRightIcon
              aria-hidden
              className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            />
          </a>
        </div>
      </div>
    </section>
  )
}

function TerminalDemo() {
  return (
    <figure className="flex flex-col gap-2 rounded-[28px] bg-sidebar p-3">
      <div
        aria-hidden
        className="flex min-h-80 flex-col gap-1.5 rounded-[20px] bg-background p-5 font-mono text-[13px] leading-relaxed"
      >
        <p className="flex gap-2">
          <span className="text-muted-foreground">❯</span>
          <span className="truncate">{TERMINAL_PROMPT}</span>
        </p>

        <ol className="mt-2 flex flex-col gap-1.5">
          {TERMINAL_SESSION.map((line, index) => (
            <motion.li
              key={index}
              initial={{ opacity: 0.2, filter: "blur(4px)" }}
              whileInView={{ opacity: 1, filter: "blur(0px)" }}
              viewport={{ once: true, amount: 1 }}
              transition={{
                duration: 0.6,
                delay: 0.2 + index * 0.4,
                ease: EASE
              }}
              className="flex items-center gap-2.5"
            >
              <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{line.text}</span>
              {"meta" in line && (
                <span className={cn("shrink-0 text-xs", META_TONE[line.kind])}>
                  {line.kind === "edit" ? (
                    <>
                      <span className="text-success">+3</span>{" "}
                      <span className="text-destructive">−1</span>
                    </>
                  ) : (
                    line.meta
                  )}
                </span>
              )}
            </motion.li>
          ))}
        </ol>

        <motion.p
          initial={{ opacity: 0.2, filter: "blur(4px)" }}
          whileInView={{ opacity: 1, filter: "blur(0px)" }}
          viewport={{ once: true, amount: 1 }}
          transition={{ duration: 0.8, delay: 2, ease: EASE }}
          className="mt-3 font-sans text-sm"
        >
          {TERMINAL_ANSWER}
        </motion.p>

        <p className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3 text-xs text-muted-foreground">
          <span className="truncate">~/proyectos/agenda</span>
          <span className="shrink-0">manual · /help</span>
        </p>
      </div>
      <figcaption className="px-2 pt-1 text-xs text-muted-foreground">
        Ejemplo de una sesión de mayo en la terminal.
      </figcaption>
    </figure>
  )
}
