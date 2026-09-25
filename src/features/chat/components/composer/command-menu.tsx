import { BookOpenIcon } from "lucide-react"
import type { SkillCommand } from "@/features/skills"

/** La lista de comandos "/" que aparece sobre el cuadro de texto. */
export function CommandMenu({
  matches,
  active,
  onChoose
}: {
  matches: SkillCommand[]
  active: number
  onChoose: (item: SkillCommand) => void
}) {
  return (
    <div
      role="listbox"
      aria-label="Comandos"
      className="absolute inset-x-0 bottom-full z-20 mb-2 max-h-64 overflow-y-auto rounded-xl bg-popover p-1 text-popover-foreground shadow-lg"
    >
      {matches.map((item, index) => (
        <button
          key={item.id}
          type="button"
          role="option"
          aria-selected={index === active}
          // Sin robar el foco al cuadro de texto.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onChoose(item)}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm aria-selected:bg-muted"
        >
          <BookOpenIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className="shrink-0 font-medium">/{item.command}</span>
          <span className="min-w-0 truncate text-muted-foreground">
            {item.description || item.name}
          </span>
        </button>
      ))}
    </div>
  )
}
