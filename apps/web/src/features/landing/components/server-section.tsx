"use client"

import type { ReactNode } from "react"
import { FileTextIcon, MailIcon, PlayIcon, ServerIcon } from "lucide-react"
import { motion } from "motion/react"
import { BrandLogo } from "@/components/brand-logo"
import { Orb } from "@/components/orb"
import { StatusPill } from "@/components/status-pill"
import { SITE } from "@/config/site"
import { CHANNELS, SERVER_FACTS, SERVER_PEOPLE } from "../libs/content"
import { SectionTitle } from "./section-title"

const EASE = [0.16, 1, 0.3, 1] as const

// Alturas de la onda de la nota de voz (px), fijas para que no cambie al recargar.
const WAVE = [6, 10, 14, 8, 16, 12, 18, 9, 13, 7, 15, 11, 6, 10, 14, 8, 5]

/** `mayo serve` + `mayo gateway`: May-O en un servidor tuyo, también en Telegram. */
export function ServerSection() {
  return (
    <section
      id="servidor"
      aria-labelledby="server-title"
      className="scroll-mt-24 bg-sidebar"
    >
      <div className="mx-auto max-w-6xl px-4 py-24 md:px-6 md:py-32">
        <div className="grid gap-12 *:min-w-0 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center">
          <div>
            <SectionTitle
              id="server-title"
              title={
                <>
                  Tu propio{" "}
                  <span className="whitespace-nowrap">{SITE.brand.name},</span>{" "}
                  en tu servidor.
                </>
              }
            >
              Con <Command>mayo serve</Command> lo instalas una vez y lo
              comparte tu familia o tu equipo. Con{" "}
              <Command>mayo gateway</Command> le escriben desde el chat que ya
              usan.
            </SectionTitle>

            <ul className="mt-10 flex flex-col gap-6">
              {SERVER_FACTS.map((fact) => (
                <li key={fact.title}>
                  <h3 className="font-medium">{fact.title}</h3>
                  <p className="mt-1 max-w-md text-sm text-muted-foreground">
                    {fact.text}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <ServerDemo />
        </div>

        <div className="mt-16 flex flex-col gap-5 border-t border-border pt-8 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-xl font-semibold tracking-tight">
              Desde el chat que ya usas
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Se une con un código, entiende notas de voz y te pide permiso con
              botones.
            </p>
          </div>
          <ul
            aria-label="Canales"
            className="flex flex-wrap gap-2"
          >
            {CHANNELS.map((channel) => (
              <li
                key={channel.id}
                className="flex items-center gap-2 rounded-full bg-background py-1 pr-1 pl-3 text-sm font-medium"
              >
                {channel.id === "email" ? (
                  <MailIcon
                    aria-hidden
                    className="size-4"
                  />
                ) : (
                  <BrandLogo
                    name={channel.id}
                    className="size-4"
                  />
                )}
                {channel.name}
                <StatusPill tone={channel.ready ? "success" : "info"}>
                  {channel.ready ? "Disponible" : "Próximamente"}
                </StatusPill>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

function Command({ children }: { children: string }) {
  return (
    <code className="rounded-md bg-background px-1.5 py-0.5 font-mono text-[0.85em] whitespace-nowrap text-foreground">
      {children}
    </code>
  )
}

/** El servidor con sus personas y, debajo, una de ellas escribiéndole por Telegram. */
function ServerDemo() {
  return (
    <div className="flex flex-col gap-3">
      <div
        aria-hidden
        className="flex flex-col gap-3 rounded-[28px] bg-background p-4"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <ServerIcon className="size-4 text-muted-foreground" />
          <span className="font-mono text-sm">mayo serve</span>
          <StatusPill tone="success">En línea</StatusPill>
          <span className="ml-auto text-xs text-muted-foreground">
            tu-vps · Docker
          </span>
        </div>
        <ul className="grid gap-2 sm:grid-cols-3">
          {SERVER_PEOPLE.map((person) => (
            <li
              key={person.name}
              className="flex items-center gap-2.5 rounded-xl bg-sidebar px-3 py-2"
            >
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-foreground text-xs font-semibold text-background">
                {person.name.charAt(0)}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">
                  {person.name}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {person.role}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <TelegramDemo />
    </div>
  )
}

function TelegramDemo() {
  return (
    <figure className="flex flex-col gap-2 rounded-[28px] bg-background p-3">
      <div
        aria-hidden
        className="flex flex-col rounded-[20px] bg-sidebar"
      >
        <div className="flex items-center gap-3 px-4 py-3">
          <Orb
            state="idle"
            size={32}
          />
          <span>
            <span className="block text-sm font-medium">{SITE.brand.name}</span>
            <span className="block text-xs text-muted-foreground">bot</span>
          </span>
          <BrandLogo
            name="telegram"
            className="ml-auto size-4 text-muted-foreground"
          />
        </div>

        <div className="flex flex-col gap-2.5 px-4 pt-2 pb-5">
          <Bubble
            from="me"
            index={0}
          >
            <span className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-lg bg-background">
                <FileTextIcon className="size-4" />
              </span>
              <span>
                <span className="block font-medium">acta-reunion.pdf</span>
                <span className="block text-xs text-muted-foreground">
                  Documento · 2 páginas
                </span>
              </span>
            </span>
          </Bubble>
          <Bubble
            from="me"
            index={1}
          >
            <span className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-full bg-foreground text-background">
                <PlayIcon className="size-3.5 translate-x-px fill-current" />
              </span>
              <span className="flex h-5 items-center gap-0.5">
                {WAVE.map((height, index) => (
                  <span
                    key={index}
                    className="w-0.5 rounded-full bg-foreground/60"
                    style={{ height }}
                  />
                ))}
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                0:06
              </span>
            </span>
          </Bubble>
          <Bubble
            from="bot"
            index={2}
          >
            <span className="block text-xs text-muted-foreground">
              «Resúmela y guárdala en mis notas»
            </span>
            <span className="mt-1.5 block">
              ¿Me dejas crear{" "}
              <span className="font-mono text-xs">notas/acta-reunion.md</span>?
            </span>
          </Bubble>
          <motion.div
            initial={{ y: 8, opacity: 0.35, filter: "blur(4px)" }}
            whileInView={{ y: 0, opacity: 1, filter: "blur(0px)" }}
            viewport={{ once: true, amount: 1 }}
            transition={{ duration: 0.7, delay: 3 * 0.45, ease: EASE }}
            className="grid max-w-[85%] grid-cols-3 gap-1.5 text-center text-sm font-medium"
          >
            <span className="rounded-xl bg-foreground py-2 text-background">
              Sí
            </span>
            <span className="rounded-xl bg-background py-2">Siempre</span>
            <span className="rounded-xl bg-background py-2">No</span>
          </motion.div>
          <Bubble
            from="bot"
            index={4}
          >
            Listo, quedó en tus notas. En corto: la entrega pasa al 20, Ana
            revisa el presupuesto y la próxima reunión es el martes.
          </Bubble>
        </div>
      </div>
      <figcaption className="px-2 pt-1 text-xs text-muted-foreground">
        Ejemplo: Ana le escribe por Telegram a su servidor.
      </figcaption>
    </figure>
  )
}

function Bubble({
  from,
  index,
  children
}: {
  from: "me" | "bot"
  index: number
  children: ReactNode
}) {
  return (
    <motion.p
      initial={{ y: 8, opacity: 0.35, filter: "blur(4px)" }}
      whileInView={{ y: 0, opacity: 1, filter: "blur(0px)" }}
      viewport={{ once: true, amount: 1 }}
      transition={{ duration: 0.7, delay: index * 0.45, ease: EASE }}
      className={
        from === "me"
          ? "ml-auto max-w-[85%] rounded-[20px] rounded-br-md bg-muted px-4 py-2.5 text-sm"
          : "max-w-[85%] rounded-[20px] rounded-bl-md bg-background px-4 py-2.5 text-sm leading-relaxed"
      }
    >
      {children}
    </motion.p>
  )
}
