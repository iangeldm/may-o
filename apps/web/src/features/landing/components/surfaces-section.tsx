"use client"

import { type ReactNode, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { ArrowRightIcon, DownloadIcon, MicIcon } from "lucide-react"
import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion
} from "motion/react"
import { BrandLogo } from "@/components/brand-logo"
import { Orb } from "@/components/orb"
import { StatusPill } from "@/components/status-pill"
import { SITE } from "@/config/site"
import { cn } from "@/libs/utils"
import { SURFACES, type SurfaceId } from "../libs/content"
import { SectionTitle } from "./section-title"

const EASE = [0.16, 1, 0.3, 1] as const

/** Cada cuánto pasa sola a la siguiente (ms). */
const CYCLE_MS = 4200

// Centro de cada nodo en el escenario de escritorio (% del ancho y del alto).
const POSITIONS: Record<SurfaceId, { x: number; y: number }> = {
  web: { x: 14, y: 20 },
  desktop: { x: 14, y: 74 },
  terminal: { x: 86, y: 20 },
  server: { x: 86, y: 74 },
  mobile: { x: 50, y: 90 }
}

const ORB = { x: 50, y: 42 }

// Medidas del dibujo de las líneas: casi las del escenario, así el punto no se deforma.
const VIEW = { width: 1100, height: 600 }

const ACTION =
  "group inline-flex h-10 items-center gap-1.5 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-[opacity,transform] duration-200 hover:opacity-85 active:scale-[0.98]"

/**
 * "Donde estés": el orbe en el centro y cada cara de May-O conectada a él.
 * Pasa sola de una a otra; tocar una la elige.
 */
export function SurfacesSection() {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { amount: 0.4 })
  const reduce = useReducedMotion()
  const [active, setActive] = useState<SurfaceId>("web")
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (!inView || paused || reduce) return
    const timer = window.setInterval(() => {
      setActive((current) => {
        const index = SURFACES.findIndex((item) => item.id === current)
        return SURFACES[(index + 1) % SURFACES.length].id
      })
    }, CYCLE_MS)
    return () => window.clearInterval(timer)
  }, [inView, paused, reduce])

  const surface = SURFACES.find((item) => item.id === active) ?? SURFACES[0]

  return (
    <section
      id="donde-estes"
      aria-labelledby="surfaces-title"
      className="scroll-mt-24 overflow-hidden bg-sidebar"
    >
      <div className="mx-auto max-w-6xl px-4 py-24 md:px-6 md:py-32">
        <SectionTitle
          id="surfaces-title"
          className="mx-auto text-center [&_p]:mx-auto"
          title={
            <>
              Un solo{" "}
              <span className="whitespace-nowrap">{SITE.brand.name},</span>{" "}
              donde estés.
            </>
          }
        >
          Empezó como un chat. Hoy el mismo asistente vive en el navegador, en
          tu computador, en la terminal y en tu propio servidor.
        </SectionTitle>

        <div
          ref={ref}
          onPointerEnter={() => setPaused(true)}
          onPointerLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
          className="mt-14"
        >
          {/* Escritorio: el mapa con las líneas. */}
          <div className="relative hidden h-[600px] lg:block">
            <Links
              active={active}
              animate={!reduce}
            />
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${ORB.x}%`, top: `${ORB.y}%` }}
            >
              <Orb
                state={paused ? "listening" : "idle"}
                size={260}
              />
            </div>
            {SURFACES.map((item) => (
              <div
                key={item.id}
                className="absolute w-60 -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: `${POSITIONS[item.id].x}%`,
                  top: `${POSITIONS[item.id].y}%`
                }}
              >
                <Node
                  id={item.id}
                  title={item.title}
                  active={item.id === active}
                  onSelect={() => setActive(item.id)}
                />
              </div>
            ))}
          </div>

          {/* Teléfono y tableta: el orbe arriba y los nodos en rejilla. */}
          <div className="flex flex-col items-center gap-8 lg:hidden">
            <Orb
              state={paused ? "listening" : "idle"}
              size={170}
            />
            <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-3">
              {SURFACES.map((item) => (
                <div
                  key={item.id}
                  // El teléfono, solo en la última fila, ocupa las dos columnas.
                  className={cn(
                    item.id === "mobile" && "col-span-2 sm:col-span-1"
                  )}
                >
                  <Node
                    id={item.id}
                    title={item.title}
                    active={item.id === active}
                    onSelect={() => setActive(item.id)}
                  />
                </div>
              ))}
            </div>
          </div>

          <div
            aria-live="polite"
            className="mx-auto mt-10 max-w-2xl text-center"
          >
            <AnimatePresence
              mode="wait"
              initial={false}
            >
              <motion.div
                key={surface.id}
                initial={{ y: 10, opacity: 0.35, filter: "blur(6px)" }}
                animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                exit={{ y: -6, opacity: 0, filter: "blur(4px)" }}
                transition={{ duration: 0.45, ease: EASE }}
                className="flex flex-col items-center gap-4"
              >
                <p className="text-lg text-balance md:text-xl">
                  <span className="font-semibold">{surface.title}.</span>{" "}
                  <span className="text-muted-foreground">{surface.text}</span>
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <SurfaceAction id={surface.id} />
                  <span className="text-xs text-muted-foreground">
                    {surface.detail}
                  </span>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  )
}

/** Las líneas del orbe a cada nodo; por la activa corre la energía. */
function Links({ active, animate }: { active: SurfaceId; animate: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
      preserveAspectRatio="none"
      className="absolute inset-0 size-full overflow-visible"
    >
      {SURFACES.map((item) => {
        const from = toView(ORB)
        const to = toView(POSITIONS[item.id])
        // Curva suave: el control queda a la altura del nodo, a medio camino.
        const path = `M ${from.x} ${from.y} Q ${(from.x + to.x) / 2} ${to.y} ${to.x} ${to.y}`
        const on = item.id === active
        return (
          <g key={item.id}>
            <path
              d={path}
              fill="none"
              vectorEffect="non-scaling-stroke"
              strokeDasharray={item.id === "mobile" ? "4 6" : undefined}
              className={cn(
                "transition-[stroke,stroke-width] duration-500",
                on ? "stroke-foreground/50" : "stroke-border"
              )}
              strokeWidth={on ? 1.5 : 1}
            />
            {on && animate && item.id !== "mobile" && (
              <circle
                r="3"
                className="fill-foreground"
              >
                <animateMotion
                  dur="1.6s"
                  repeatCount="indefinite"
                  path={path}
                  keyPoints="0;1"
                  keyTimes="0;1"
                  calcMode="linear"
                />
              </circle>
            )}
          </g>
        )
      })}
    </svg>
  )
}

function toView(point: { x: number; y: number }) {
  return {
    x: (point.x / 100) * VIEW.width,
    y: (point.y / 100) * VIEW.height
  }
}

function Node({
  id,
  title,
  active,
  onSelect
}: {
  id: SurfaceId
  title: string
  active: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      onMouseEnter={onSelect}
      className={cn(
        "group flex w-full flex-col gap-2 rounded-[20px] p-2 text-left transition-[background-color,box-shadow,transform] duration-300",
        active
          ? "bg-background shadow-lg lg:scale-[1.04]"
          : "bg-background/60 hover:bg-background"
      )}
    >
      <span
        aria-hidden
        className={cn(
          "block h-24 overflow-hidden rounded-[14px] bg-sidebar transition-opacity duration-300",
          !active && "opacity-70 group-hover:opacity-100"
        )}
      >
        {MOCKS[id]}
      </span>
      <span className="flex items-center justify-between gap-2 px-1.5 pb-0.5">
        <span className="text-sm font-semibold">{title}</span>
        {id === "mobile" && <StatusPill tone="info">Pronto</StatusPill>}
      </span>
    </button>
  )
}

function SurfaceAction({ id }: { id: SurfaceId }) {
  const arrow = (
    <ArrowRightIcon
      aria-hidden
      className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
    />
  )

  if (id === "web") {
    return (
      <Link
        href={SITE.routes.chat}
        className={ACTION}
      >
        Probar el chat {arrow}
      </Link>
    )
  }
  if (id === "desktop") {
    return (
      <a
        href={SITE.site.desktopDownload}
        target="_blank"
        rel="noreferrer"
        className={ACTION}
      >
        <DownloadIcon
          aria-hidden
          className="size-4"
        />
        Descargar
      </a>
    )
  }
  if (id === "mobile") return <StatusPill tone="info">Próximamente</StatusPill>

  return (
    <a
      href={id === "terminal" ? "#terminal" : "#servidor"}
      className={ACTION}
    >
      {id === "terminal" ? "Ver la terminal" : "Ver el servidor"} {arrow}
    </a>
  )
}

/*
 * Cada cara en miniatura, con las piezas de la app (ilustraciones).
 */

function Line({ className }: { className?: string }) {
  return <span className={cn("block h-1.5 rounded-full bg-muted", className)} />
}

const MOCKS: Record<SurfaceId, ReactNode> = {
  web: (
    <span className="flex h-full flex-col">
      <span className="flex items-center gap-1.5 px-2.5 pt-2">
        <span className="size-1.5 rounded-full bg-muted-foreground/40" />
        <span className="size-1.5 rounded-full bg-muted-foreground/40" />
        <span className="ml-1 rounded-full bg-background px-2 py-px text-[9px] text-muted-foreground">
          may-o.vercel.app
        </span>
      </span>
      <span className="flex flex-1 flex-col justify-end gap-1.5 p-2.5">
        <Line className="ml-auto w-1/2" />
        <Line className="w-3/4" />
        <span className="mt-1 flex h-5 items-center justify-end rounded-lg bg-background px-1">
          <span className="size-3.5 rounded-full bg-foreground" />
        </span>
      </span>
    </span>
  ),
  desktop: (
    <span className="relative flex h-full flex-col">
      <span className="flex items-center gap-1 px-2.5 pt-2">
        <span className="size-1.5 rounded-full bg-muted-foreground/40" />
        <span className="size-1.5 rounded-full bg-muted-foreground/40" />
        <span className="size-1.5 rounded-full bg-muted-foreground/40" />
      </span>
      <span className="flex flex-1 items-end justify-center pb-2.5">
        <span className="flex items-center gap-1.5 rounded-full bg-background py-1 pr-2.5 pl-1 shadow-md">
          <span className="grid size-4 place-items-center rounded-full bg-foreground">
            <MicIcon className="size-2.5 text-background" />
          </span>
          <span className="text-[9px]">«Mayo, abre Spotify»</span>
        </span>
      </span>
    </span>
  ),
  terminal: (
    <span className="flex h-full flex-col gap-1 p-2.5 font-mono text-[9px] leading-tight">
      <span>
        <span className="text-muted-foreground">❯ </span>mayo
      </span>
      <span className="text-muted-foreground">· Leyó src/app.ts</span>
      <span className="text-muted-foreground">· Ejecutó pnpm test</span>
      <span className="text-success">ok</span>
    </span>
  ),
  server: (
    <span className="flex h-full items-center gap-2 p-2.5">
      <span className="flex flex-1 flex-col gap-1">
        {[0, 1, 2].map((row) => (
          <span
            key={row}
            className="flex items-center gap-1.5 rounded-md bg-background px-1.5 py-1"
          >
            <span className="size-1.5 rounded-full bg-success" />
            <Line className="h-1 flex-1" />
          </span>
        ))}
      </span>
      <span className="grid size-8 place-items-center rounded-full bg-background">
        <BrandLogo
          name="telegram"
          className="size-4"
        />
      </span>
    </span>
  ),
  mobile: (
    <span className="flex h-full items-end justify-center">
      <span className="flex h-[84px] w-12 flex-col gap-1 rounded-t-[10px] border border-b-0 border-dashed border-muted-foreground/40 p-1.5 pt-3">
        <Line className="ml-auto w-2/3" />
        <Line className="w-3/4" />
      </span>
    </span>
  )
}
