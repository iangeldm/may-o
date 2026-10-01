import {
  BrainIcon,
  FileTextIcon,
  MessagesSquareIcon,
  PlusIcon
} from "lucide-react"
import { SITE } from "@/config/site"

const FEATURES = [
  {
    icon: MessagesSquareIcon,
    title: "Conversaciones juntas",
    text: "Cada chat del proyecto sabe de los demás."
  },
  {
    icon: FileTextIcon,
    title: "Tus documentos",
    text: "Sube PDF o texto y la IA los consulta y los cita."
  },
  {
    icon: BrainIcon,
    title: "Memoria propia",
    text: `${SITE.brand.name} recuerda decisiones y datos del proyecto.`
  }
]

/** Estado vacío: qué es un proyecto y el botón para crear el primero. */
export function ProjectsEmpty({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="flex flex-col items-center rounded-[28px] bg-sidebar px-6 py-14 text-center">
      <h2 className="font-heading text-2xl font-semibold tracking-tight text-balance">
        Tu primer proyecto
      </h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
        Un espacio para un tema que dura: una tesis, un cliente, un curso. Lo
        que hables dentro queda conectado.
      </p>

      <ul className="mt-8 grid w-full max-w-3xl gap-3 text-left sm:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <li
            key={title}
            className="rounded-2xl bg-background p-4"
          >
            <Icon className="size-4 text-muted-foreground" />
            <p className="mt-3 text-sm font-medium">{title}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {text}
            </p>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={onCreate}
        className="mt-8 flex h-10 items-center gap-2 rounded-lg bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-85"
      >
        <PlusIcon className="size-4" />
        Crear proyecto
      </button>
    </div>
  )
}
