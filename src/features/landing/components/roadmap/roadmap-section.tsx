import { SITE } from "@/config/site"
import { ROADMAP } from "../../libs/content"
import { DesktopConcept } from "./desktop-concept"
import { SlashConcept } from "./slash-concept"

/**
 * "De responder a hacer": lo que viene (marcado como próximamente) y, al
 * lado, los comandos con "/", que ya existen.
 */
export function RoadmapSection() {
  return (
    <section
      id="lo-que-viene"
      aria-labelledby="roadmap-title"
      className="mx-auto max-w-6xl scroll-mt-24 px-4 py-24 md:px-6 md:py-32"
    >
      <div className="grid gap-12 *:min-w-0 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center">
        <div>
          <h2
            id="roadmap-title"
            className="font-heading text-4xl leading-[1.05] font-semibold tracking-[-0.02em] text-balance md:text-5xl"
          >
            De responder a hacer.
          </h2>
          <p className="mt-5 max-w-md text-muted-foreground md:text-lg">
            <span className="whitespace-nowrap">{SITE.brand.name}</span> ya usa
            las herramientas que conectas (MCP) y te pide permiso antes de
            cambiar algo. Lo próximo: que actúe también en tu computador.
          </p>
        </div>
        <DesktopConcept />
      </div>

      <div className="mt-16 grid gap-12 *:min-w-0 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
        <ul className="grid gap-x-10 sm:grid-cols-2">
          {ROADMAP.map((item) => (
            <li
              key={item.title}
              className="border-t border-border py-6"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="font-medium">{item.title}</h3>
                <span className="rounded-full bg-info/10 px-2 py-0.5 text-xs font-medium text-info">
                  Próximamente
                </span>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{item.text}</p>
            </li>
          ))}
        </ul>
        <SlashConcept />
      </div>
    </section>
  )
}
