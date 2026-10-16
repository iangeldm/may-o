import { useInput } from "ink"
import { useMemo } from "react"
import { THEMES } from "../theme"
import { Dialog } from "../ui/dialog"
import { Select, type SelectItem } from "../ui/select"

/*
 * /theme: los temas con vista previa en vivo. Al moverte por la lista la
 * pantalla se pinta con ese tema; Enter lo deja, Esc vuelve al de antes
 * (quien abre el diálogo guarda y restaura).
 */

export function ThemeDialog({
  current,
  onPreview,
  onChoose,
  onClose
}: {
  /** El id del tema que está guardado. */
  current: string
  onPreview: (id: string) => void
  onChoose: (id: string) => void
  onClose: () => void
}) {
  useInput((_input, key) => {
    if (key.escape) onClose()
  })
  const items = useMemo(
    () =>
      THEMES.map((item): SelectItem<string> => ({
        key: item.id,
        title: item.name,
        description: item.theme.dark ? "oscuro" : "claro",
        mark: item.id === current ? "●" : undefined,
        markTone: "success",
        tag: item.id === "mayo" ? "por defecto" : undefined,
        value: item.id
      })),
    [current]
  )
  return (
    <Dialog
      title="Tema"
      width={56}
      keys={[
        ["↑↓", "probar"],
        ["enter", "elegir"]
      ]}
    >
      <Select
        items={items}
        height={10}
        placeholder="Buscar tema…"
        onCursor={(item) => onPreview(item.value)}
        onSelect={(chosen) => onChoose(chosen.value)}
      />
    </Dialog>
  )
}
