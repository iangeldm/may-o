"use client"

import dynamic from "next/dynamic"
import {
  BlocksIcon,
  BookOpenIcon,
  ChartColumnIcon,
  DatabaseIcon,
  ListFilterIcon,
  type LucideIcon,
  MicIcon,
  MonitorIcon,
  PlugIcon,
  PuzzleIcon,
  ServerIcon,
  SlidersHorizontalIcon,
  UserIcon
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"
import type { ExtensionsKind } from "@/features/plugins"
import { useLocalStt } from "@/hooks/use-local-stt"
import type { ModelInfo } from "@/libs/ai/models"
import type { Profile } from "@/types/profile"
import type { SettingsTab, SettingsView } from "../../types"
import { DataTab } from "./data-tab"
import { GeneralTab } from "./general-tab"
import { ModelsTab } from "./models-tab"
import { PersonalizationTab } from "./personalization-tab"
import { ProvidersTab } from "./providers-tab"
import { TabLoading } from "./tab-status"
import { UsageTab } from "./usage-tab"

/*
 * El marketplace se carga al abrir su sección: así no pesa en el chat y no
 * forma un ciclo (Extensiones usa el marco del chat, que usa este menú).
 */
const ExtensionsTab = dynamic(
  () => import("@/features/plugins").then((module) => module.ExtensionsTab),
  {
    ssr: false,
    loading: () => <TabLoading />
  }
)

// La app de escritorio: audio, atajos, ventana y datos del equipo.
const DesktopSettings = dynamic(
  () => import("@/features/assistant").then((module) => module.DesktopSettings),
  {
    ssr: false,
    loading: () => <TabLoading />
  }
)

// El asistente de voz solo existe en el escritorio (y usa su propio marco).
const AssistantSettings = dynamic(
  () =>
    import("@/features/assistant").then((module) => module.AssistantSettings),
  {
    ssr: false,
    loading: () => <TabLoading />
  }
)

// Tu servidor propio (mayo serve): solo en el escritorio.
const RemoteSettings = dynamic(
  () => import("@/features/remote").then((module) => module.RemoteSettings),
  {
    ssr: false,
    loading: () => <TabLoading />
  }
)

type Tab = {
  value: SettingsTab
  label: string
  icon: LucideIcon
  /** Una línea bajo el título: qué se hace en esa sección. */
  description: string
}

const TABS: Tab[] = [
  {
    value: "general",
    label: "General",
    icon: UserIcon,
    description: "Tu perfil, el tema y la sesión."
  },
  {
    value: "personalization",
    label: "Personalización",
    icon: SlidersHorizontalIcon,
    description: "Lo que la IA sabe de ti y cómo quieres que responda."
  },
  {
    value: "providers",
    label: "Proveedores",
    icon: BlocksIcon,
    description: "Conecta tus claves para usar más modelos y voces."
  },
  {
    value: "models",
    label: "Modelos",
    icon: ListFilterIcon,
    description: "Elige qué modelos ves al escoger uno."
  },
  {
    value: "usage",
    label: "Uso",
    icon: ChartColumnIcon,
    description: "Cuánto gastas, tus límites y el uso de cada modelo."
  },
  {
    value: "data",
    label: "Control de datos",
    icon: DatabaseIcon,
    description: "Exporta, importa, archiva o borra tus conversaciones."
  },
  {
    value: "desktop",
    label: "Escritorio",
    icon: MonitorIcon,
    description:
      "Micrófono, atajos de teclado, la ventana y los datos de este equipo."
  },
  {
    value: "assistant",
    label: "Asistente",
    icon: MicIcon,
    description:
      "Tu asistente de voz: despertarlo, cómo te oye y qué hace solo."
  },
  {
    value: "remote",
    label: "Instancia remota",
    icon: ServerIcon,
    description:
      "Tu propio servidor de May-O: agrégalo, habla con su agente y conecta Telegram."
  }
]

// Lo que suma habilidades a May-O: el mismo marketplace de /extensions.
const MARKETPLACE: Tab[] = [
  {
    value: "skills",
    label: "Habilidades",
    icon: BookOpenIcon,
    description: "Instrucciones que la IA usa cuando las necesita."
  },
  {
    value: "connectors",
    label: "Conectores",
    icon: PlugIcon,
    description: "Servicios que la IA puede consultar y usar por ti."
  },
  {
    value: "extensions",
    label: "Extensiones",
    icon: PuzzleIcon,
    description: "Paquetes de habilidades y conectores listos para agregar."
  }
]

const GROUPS = [
  { title: "Configuración", tabs: TABS },
  { title: "Personalizar", tabs: MARKETPLACE }
]

interface SettingsDialogProps {
  /** La sección abierta (`null` = cerrado) y, en el marketplace, Mías o Descubrir. */
  view: SettingsView
  onTabChange: (tab: SettingsTab | null) => void
  profile: Profile
  /** Todos los modelos de tus claves y los que se ven al elegir en el chat. */
  models: ModelInfo[]
  chatModels: ModelInfo[]
  /** Los de Work y la voz (con los de este equipo): Configuración → Asistente. */
  workModels: ModelInfo[]
  failedProviders: string[]
}

/** Modal de configuración con pestañas. */
export function SettingsDialog({
  view,
  onTabChange,
  profile,
  models,
  chatModels,
  workModels,
  failedProviders
}: SettingsDialogProps) {
  const { tab, scope } = view
  const desktop = useLocalStt()
  const tabs = desktop
    ? TABS
    : TABS.filter(
        (item) =>
          item.value !== "assistant" &&
          item.value !== "desktop" &&
          item.value !== "remote"
      )
  const groups = [{ title: "Configuración", tabs }, GROUPS[1]]
  const current =
    [...tabs, ...MARKETPLACE].find((item) => item.value === tab) ?? TABS[0]
  const isMarketplace = MARKETPLACE.includes(current)

  return (
    <Dialog
      open={tab !== null}
      onOpenChange={(open) => !open && onTabChange(null)}
    >
      <DialogContent className="flex h-[min(42rem,90dvh)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-4xl md:flex-row">
        <nav
          aria-label="Secciones de configuración"
          className="flex shrink-0 [scrollbar-width:none] gap-1 overflow-x-auto bg-sidebar p-2 pr-12 max-md:[mask-image:linear-gradient(to_left,transparent_2.5rem,#000_4.5rem)] md:w-56 md:flex-col md:gap-5 md:overflow-y-auto md:px-3 md:pt-4 md:pb-3"
        >
          <DialogTitle className="hidden px-2.5 font-heading text-lg font-semibold tracking-tight md:block">
            Configuración
          </DialogTitle>
          {groups.map((group) => (
            <div
              key={group.title}
              className="flex shrink-0 gap-1 md:flex-col md:gap-px"
            >
              <p className="hidden px-2.5 pb-1 text-xs font-medium text-muted-foreground md:block">
                {group.title}
              </p>
              {group.tabs.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => onTabChange(value)}
                  aria-current={value === current.value ? "page" : undefined}
                  className={`flex h-8 shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition-colors ${
                    value === current.value
                      ? "bg-background font-medium text-foreground shadow-xs dark:bg-foreground/10 dark:shadow-none"
                      : "text-foreground/75 hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <Icon className="size-4 shrink-0" />
                  {label}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* Queda fijo al bajar: siempre se sabe en qué sección se está. */}
          <header className="sticky top-0 z-10 bg-popover px-5 pt-5 pr-14 pb-4 md:px-8 md:pt-6">
            <h2 className="font-heading text-xl font-semibold tracking-tight">
              {current.label}
            </h2>
            <DialogDescription className="mt-1 text-sm text-muted-foreground">
              {current.description}
            </DialogDescription>
          </header>

          <div
            // Al cambiar de sección el contenido entra suave, sin saltar.
            key={current.value}
            className="animate-in px-5 pt-2 pb-10 duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] fade-in-0 slide-in-from-bottom-1 motion-reduce:animate-none md:px-8"
          >
            {isMarketplace ? (
              <ExtensionsTab
                key={scope}
                kind={current.value as ExtensionsKind}
                onKindChange={onTabChange}
                initialScope={scope}
              />
            ) : (
              <div className="flex max-w-2xl flex-col gap-8">
                {current.value === "general" && (
                  <GeneralTab profile={profile} />
                )}
                {current.value === "personalization" && (
                  <PersonalizationTab
                    profile={profile}
                    models={chatModels}
                  />
                )}
                {current.value === "providers" && (
                  <ProvidersTab
                    profile={profile}
                    failedProviders={failedProviders}
                  />
                )}
                {current.value === "models" && (
                  <ModelsTab
                    profile={profile}
                    models={models}
                    onOpenProviders={() => onTabChange("providers")}
                  />
                )}
                {current.value === "usage" && <UsageTab models={models} />}
                {current.value === "data" && <DataTab />}
                {current.value === "desktop" && <DesktopSettings />}
                {current.value === "remote" && <RemoteSettings />}
                {current.value === "assistant" && (
                  <AssistantSettings models={workModels} />
                )}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
