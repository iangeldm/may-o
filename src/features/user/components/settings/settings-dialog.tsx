"use client"

import dynamic from "next/dynamic"
import {
  BlocksIcon,
  BookOpenIcon,
  ChartColumnIcon,
  DatabaseIcon,
  type LucideIcon,
  PlugIcon,
  PuzzleIcon,
  SlidersHorizontalIcon,
  UserIcon,
  UserRoundCogIcon
} from "lucide-react"
import { SubmitButton } from "@/components/form/submit-button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"
import { SITE } from "@/config/site"
import type { Profile } from "@/types/profile"
import { signOut } from "../../actions/sign-out"
import type { ModelOption, SettingsTab, SettingsView } from "../../types"
import { DataTab } from "./data-tab"
import { GeneralTab } from "./general-tab"
import { PersonalizationTab } from "./personalization-tab"
import { ProvidersTab } from "./providers-tab"
import { TabSection } from "./tab-section"
import { UsageTab } from "./usage-tab"

/*
 * El marketplace se carga al abrir su sección: así no pesa en el chat y no
 * forma un ciclo (Extensiones usa el marco del chat, que usa este menú).
 */
const ExtensionsTab = dynamic(
  () => import("@/features/plugins").then((module) => module.ExtensionsTab),
  {
    ssr: false,
    loading: () => <p className="text-sm text-muted-foreground">Cargando…</p>
  }
)

type Tab = { value: SettingsTab; label: string; icon: LucideIcon }

const TABS: Tab[] = [
  { value: "general", label: "General", icon: UserIcon },
  {
    value: "personalization",
    label: "Personalización",
    icon: SlidersHorizontalIcon
  },
  { value: "providers", label: "Proveedores", icon: BlocksIcon },
  { value: "usage", label: "Uso", icon: ChartColumnIcon },
  { value: "data", label: "Control de datos", icon: DatabaseIcon },
  { value: "account", label: "Cuenta", icon: UserRoundCogIcon }
]

// Lo que suma habilidades a May-O: el mismo marketplace de /extensions.
const MARKETPLACE: Tab[] = [
  { value: "skills", label: "Habilidades", icon: BookOpenIcon },
  { value: "connectors", label: "Conectores", icon: PlugIcon },
  { value: "extensions", label: "Extensiones", icon: PuzzleIcon }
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
  models: ModelOption[]
  failedProviders: string[]
}

/** Modal de configuración con pestañas. */
export function SettingsDialog({
  view,
  onTabChange,
  profile,
  models,
  failedProviders
}: SettingsDialogProps) {
  const { tab, scope, notice } = view
  const current =
    [...TABS, ...MARKETPLACE].find((item) => item.value === tab) ?? TABS[0]
  const isMarketplace = MARKETPLACE.includes(current)

  return (
    <Dialog
      open={tab !== null}
      onOpenChange={(open) => !open && onTabChange(null)}
    >
      <DialogContent className="flex h-[min(46rem,90dvh)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-5xl md:flex-row">
        <nav
          aria-label="Secciones de configuración"
          className="flex shrink-0 gap-1 overflow-x-auto bg-sidebar p-3 md:w-56 md:flex-col"
        >
          <DialogTitle className="sr-only">Configuración</DialogTitle>
          {GROUPS.map((group) => (
            <div
              key={group.title}
              className="flex shrink-0 gap-1 md:flex-col"
            >
              <p className="hidden px-3 pt-3 pb-1 text-xs font-medium text-muted-foreground md:block">
                {group.title}
              </p>
              {group.tabs.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => onTabChange(value)}
                  aria-current={value === current.value ? "page" : undefined}
                  className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                    value === current.value
                      ? "bg-background font-medium text-foreground shadow-xs"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <Icon className="size-4" />
                  {label}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6 md:px-8">
          <h2 className="font-heading text-2xl font-semibold tracking-tight">
            {current.label}
          </h2>
          <DialogDescription className="sr-only">
            Ajustes de tu cuenta en {SITE.brand.name}
          </DialogDescription>

          {isMarketplace && (
            <div className="mt-6">
              <ExtensionsTab
                key={scope}
                kind={current.value as "skills" | "connectors" | "extensions"}
                onKindChange={onTabChange}
                initialScope={scope}
                notice={notice}
                isAdmin={profile.isAdmin}
              />
            </div>
          )}

          <div className="mt-6 flex max-w-2xl flex-col gap-8">
            {current.value === "general" && <GeneralTab profile={profile} />}
            {current.value === "personalization" && (
              <PersonalizationTab
                profile={profile}
                models={models}
              />
            )}
            {current.value === "providers" && (
              <ProvidersTab
                profile={profile}
                failedProviders={failedProviders}
              />
            )}
            {current.value === "usage" && <UsageTab models={models} />}
            {current.value === "data" && <DataTab />}
            {current.value === "account" && <AccountTab profile={profile} />}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function AccountTab({ profile }: { profile: Profile }) {
  return (
    <TabSection
      title="Sesión"
      description={`Entraste como ${profile.email}.`}
    >
      <form action={signOut}>
        <SubmitButton>Cerrar sesión</SubmitButton>
      </form>
    </TabSection>
  )
}
