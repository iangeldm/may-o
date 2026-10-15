import { DESKTOP_POWERS } from "../../libs/content"
import { DownloadCta } from "../download-cta"
import { SectionTitle } from "../section-title"
import { VoiceDemo } from "./voice-demo"
import { WorkDemo } from "./work-demo"

/** La app de escritorio: «Mayo» por voz y Work, el agente del PC. */
export function DesktopSection() {
  return (
    <section
      id="escritorio"
      aria-labelledby="desktop-title"
      className="scroll-mt-24 bg-sidebar"
    >
      <div className="mx-auto max-w-6xl px-4 py-24 md:px-6 md:py-32">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <SectionTitle
            id="desktop-title"
            title="Dile «Mayo» y tu PC te hace caso."
          >
            La app de escritorio trae todo lo de la web y le suma lo que solo se
            puede hacer en tu equipo. Lo que oye el micrófono y lo que hace Work
            se quedan ahí.
          </SectionTitle>
          <div className="flex shrink-0 flex-col gap-2 lg:items-end">
            <DownloadCta
              variant="solid"
              className="self-start lg:self-end"
            />
            <p className="text-xs text-muted-foreground">
              Gratis · Windows 10/11, macOS (Apple Silicon) y Linux x64
            </p>
          </div>
        </div>

        <div className="mt-16 grid gap-12 *:min-w-0 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center">
          <ul className="flex flex-col gap-8">
            {DESKTOP_POWERS.map((power) => (
              <li key={power.title}>
                <h3 className="text-xl font-semibold tracking-tight">
                  {power.title}
                </h3>
                <p className="mt-2 max-w-md text-muted-foreground">
                  {power.text}
                </p>
              </li>
            ))}
          </ul>
          <VoiceDemo />
        </div>

        <div className="mt-24 grid gap-12 *:min-w-0 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center">
          <div className="lg:order-last">
            <h3 className="font-heading text-3xl leading-[1.1] font-semibold tracking-[-0.02em] text-balance md:text-4xl">
              Work, el agente de tu PC.
            </h3>
            <p className="mt-4 max-w-md text-muted-foreground md:text-lg">
              Cada conversación vive en una carpeta tuya. Lee, crea, edita y
              mueve archivos, ejecuta comandos y comprueba lo que hizo. Lo
              peligroso pide permiso, y un botón deshace el último pedido.
            </p>
            <p className="mt-6 max-w-md text-sm text-muted-foreground">
              Y además: pregunta rápida con Alt+Espacio desde cualquier app,
              modo compacto siempre encima, bandeja y actualizaciones
              automáticas.
            </p>
          </div>
          <WorkDemo />
        </div>

        <p className="mt-16 max-w-2xl text-xs text-muted-foreground">
          Windows es la versión completa. En macOS y Linux todavía no hace las
          acciones del sistema. Los instaladores aún no están firmados: tu
          sistema puede pedirte confirmar la primera vez.
        </p>
      </div>
    </section>
  )
}
