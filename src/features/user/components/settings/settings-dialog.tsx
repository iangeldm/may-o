"use client"

import {
  BlocksIcon,
  ChartColumnIcon,
  DatabaseIcon,
  type LucideIcon,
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
import type { ModelOption, SettingsTab } from "../../types"
import { DataTab } from "./data-tab"
import { GeneralTab } from "./general-tab"
import { PersonalizationTab } from "./personalization-tab"
import { ProvidersTab } from "./providers-tab"
import { TabSection } from "./tab-section"
import { UsageTab } from "./usage-tab"

const TABS: { value: SettingsTab; label: string; icon: LucideIcon }[] = [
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

interface SettingsDialogProps {
  tab: SettingsTab | null
  onTabChange: (tab: SettingsTab | null) => void
  profile: Profile
  models: ModelOption[]
  failedProviders: string[]
}

/** Modal de configuración con pestañas. `tab` en `null` = cerrado. */
export function SettingsDialog({
  tab,
  onTabChange,
  profile,
  models,
  failedProviders
}: SettingsDialogProps) {
  const current = TABS.find((item) => item.value === tab) ?? TABS[0]

  return (
    <Dialog
      open={tab !== null}
      onOpenChange={(open) => !open && onTabChange(null)}
    >
      <DialogContent className="flex h-[min(40rem,90dvh)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-3xl md:flex-row">
        <nav
          aria-label="Secciones de configuración"
          className="flex shrink-0 gap-1 overflow-x-auto bg-sidebar p-3 md:w-56 md:flex-col"
        >
          <DialogTitle className="hidden px-3 pt-2 pb-3 font-heading text-lg font-semibold tracking-tight md:block">
            Configuración
          </DialogTitle>
          {TABS.map(({ value, label, icon: Icon }) => (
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
        </nav>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6 md:px-8">
          <h2 className="font-heading text-2xl font-semibold tracking-tight">
            {current.label}
          </h2>
          <DialogDescription className="sr-only">
            Ajustes de tu cuenta en {SITE.brand.name}
          </DialogDescription>

          <div className="mt-6 flex flex-col gap-8">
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
