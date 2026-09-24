import { XIcon } from "lucide-react"
import { ModelMark } from "@/components/models/model-mark"
import { type ModelInfo, findModel } from "@/libs/ai/models"

interface ModelChipsProps {
  models: ModelInfo[]
  selected: string[]
  onRemove: (modelId: string) => void
  disabled: boolean
}

/** Los modelos elegidos para la batalla, cada uno con su "x" para quitarlo. */
export function ModelChips({
  models,
  selected,
  onRemove,
  disabled
}: ModelChipsProps) {
  return (
    <ul
      aria-label="Modelos de la batalla"
      className="contents"
    >
      {selected.map((id) => {
        const model = findModel(models, id)
        return (
          <li
            key={id}
            className="flex h-9 items-center gap-2 rounded-xl bg-sidebar pr-1 pl-2 text-sm font-medium"
          >
            <ModelMark
              modelId={model.id}
              provider={model.provider}
            />
            <span className="max-w-36 truncate">{model.name}</span>
            <button
              type="button"
              onClick={() => onRemove(id)}
              disabled={disabled}
              aria-label={`Quitar ${model.name}`}
              className="grid size-7 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
            >
              <XIcon className="size-3.5" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}
