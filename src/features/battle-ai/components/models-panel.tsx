import { SITE } from "@/config/site"
import type { ModelInfo } from "@/libs/ai/models"
import { AddModelsButton } from "./add-models-button"
import { AdvancedInstructions } from "./advanced-instructions"
import { ModelChips } from "./model-chips"

interface ModelsPanelProps {
  models: ModelInfo[]
  failedProviders: string[]
  selected: string[]
  onToggleModel: (modelId: string) => void
  instructions: string
  onInstructionsChange: (value: string) => void
  busy: boolean
}

/** Quién pelea: los modelos elegidos, el buscador y las instrucciones. */
export function ModelsPanel({
  models,
  failedProviders,
  selected,
  onToggleModel,
  instructions,
  onInstructionsChange,
  busy
}: ModelsPanelProps) {
  return (
    <section
      aria-labelledby="battle-models"
      className="flex flex-col gap-4 rounded-2xl bg-background p-4"
    >
      <header>
        <div className="flex items-baseline justify-between gap-3">
          <h2
            id="battle-models"
            className="text-sm font-semibold"
          >
            Modelos
          </h2>
          <p className="text-xs text-muted-foreground tabular-nums">
            <span className="font-semibold text-foreground">
              {selected.length}
            </span>
            /{SITE.limits.battle.maxModels} elegidos
          </p>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Elige dos o más para compararlos.
        </p>
      </header>

      <div className="flex flex-wrap gap-1.5">
        <ModelChips
          models={models}
          selected={selected}
          onRemove={onToggleModel}
          disabled={busy}
        />
        <AddModelsButton
          models={models}
          failedProviders={failedProviders}
          selected={selected}
          onToggle={onToggleModel}
          disabled={busy || selected.length >= SITE.limits.battle.maxModels}
        />
      </div>

      <AdvancedInstructions
        value={instructions}
        onChange={onInstructionsChange}
        disabled={busy}
      />
    </section>
  )
}
