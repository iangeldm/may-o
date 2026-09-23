"use client"

import { useEffect, useRef, useState } from "react"
import { CheckIcon, SearchIcon, ShuffleIcon } from "lucide-react"
import { useInView, useReducedMotion } from "motion/react"
import { BrandLogo } from "@/components/brand-logo"
import { cn } from "@/libs/utils"
import type { ShowcaseProvider } from "../../types"

const AUTO: ShowcaseProvider = {
  id: "auto",
  name: "Automático",
  description: "OpenRouter elige por ti un modelo gratuito."
}

/** El selector de modelos recreado para tocar. Si nadie lo toca, cambia solo. */
export function ModelShowcase({
  providers
}: {
  providers: ShowcaseProvider[]
}) {
  const options = [AUTO, ...providers]
  const [active, setActive] = useState(0)
  const [touched, setTouched] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { amount: 0.5 })
  const reduce = useReducedMotion()

  useEffect(() => {
    if (!inView || touched || reduce) return
    const timer = window.setInterval(
      () => setActive((index) => (index + 1) % options.length),
      2400
    )
    return () => window.clearInterval(timer)
  }, [inView, touched, reduce, options.length])

  const current = options[active]
  const previous = options[(active - 1 + options.length) % options.length]

  return (
    <div
      ref={ref}
      className="grid grid-cols-1 gap-3 *:min-w-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
    >
      <div className="rounded-[20px] bg-sidebar p-2">
        <p className="flex h-10 items-center gap-2 px-3 text-sm text-muted-foreground">
          <SearchIcon
            aria-hidden
            className="size-4"
          />
          Buscar modelo…
        </p>
        <ul
          aria-label="Proveedores disponibles"
          className="flex flex-col gap-0.5"
        >
          {options.map((option, index) => (
            <li key={option.id}>
              <button
                type="button"
                aria-pressed={index === active}
                onClick={() => {
                  setTouched(true)
                  setActive(index)
                }}
                onPointerEnter={() => {
                  setTouched(true)
                  setActive(index)
                }}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors",
                  index === active ? "bg-background" : "hover:bg-muted"
                )}
              >
                <Mark provider={option} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">
                    {option.name}
                  </span>
                  <span className="block text-xs text-pretty text-muted-foreground">
                    {option.description}
                  </span>
                </span>
                <CheckIcon
                  aria-hidden
                  className={cn(
                    "size-4 shrink-0 transition-opacity",
                    index === active ? "opacity-100" : "opacity-0"
                  )}
                />
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col justify-end gap-4 rounded-[20px] bg-sidebar p-5">
        <p className="ml-auto max-w-[90%] rounded-[20px] bg-background px-4 py-2.5 text-sm">
          ¿Me explicas en simple qué es la inflación?
        </p>

        <p
          aria-hidden
          className="flex items-center gap-3 text-xs text-muted-foreground"
        >
          <span className="h-px flex-1 bg-border" />
          Ahora responde {current.name}
          <span className="h-px flex-1 bg-border" />
        </p>

        <div
          key={current.id}
          aria-live="polite"
          className="animate-in duration-500 fade-in slide-in-from-bottom-1"
        >
          <span className="flex items-center gap-2 text-xs">
            <Mark
              provider={current}
              small
            />
            <span className="font-semibold">{current.name}</span>
          </span>
          <p className="mt-2 text-sm leading-relaxed">
            Es cuando los precios suben con el tiempo y, con el mismo dinero, te
            alcanza para menos. Si un café costaba 3.000 y ahora cuesta 3.300,
            hubo un 10 % de inflación en el café.
          </p>
        </div>

        <p className="text-xs text-muted-foreground">
          Antes respondía {previous.name}. La conversación sigue igual.
        </p>
      </div>
    </div>
  )
}

function Mark({
  provider,
  small = false
}: {
  provider: ShowcaseProvider
  small?: boolean
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-lg bg-muted",
        small ? "size-5 rounded-md" : "size-8"
      )}
    >
      {provider.id === "auto" ? (
        <ShuffleIcon className={small ? "size-3" : "size-4"} />
      ) : (
        <BrandLogo
          name={provider.id}
          className={small ? "size-3" : "size-4.5"}
        />
      )}
    </span>
  )
}
