import { StatusPill } from "@/components/status-pill"
import { ROADMAP } from "../libs/content"
import { SectionTitle } from "./section-title"

/** Lo que todavía no existe, dicho como tal. */
export function RoadmapSection() {
  return (
    <section
      id="lo-que-viene"
      aria-labelledby="roadmap-title"
      className="mx-auto grid max-w-6xl scroll-mt-24 gap-12 px-4 py-24 *:min-w-0 md:px-6 md:py-32 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start"
    >
      <SectionTitle
        id="roadmap-title"
        title="Lo que viene."
      >
        Lo demás ya está arriba y lo puedes usar hoy. Esto es lo que falta.
      </SectionTitle>

      <ul className="flex flex-col">
        {ROADMAP.map((item) => (
          <li
            key={item.title}
            className="grid gap-2 border-t border-border py-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline sm:gap-x-6"
          >
            <div>
              <h3 className="text-xl font-semibold tracking-tight">
                {item.title}
              </h3>
              <p className="mt-2 max-w-md text-muted-foreground">{item.text}</p>
            </div>
            <div className="row-start-1 sm:row-start-auto">
              <StatusPill tone="info">Próximamente</StatusPill>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
