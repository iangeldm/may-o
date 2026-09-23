import { KeyRoundIcon } from "lucide-react"

/** Aviso cuando no hay ningún proveedor conectado: sin él no hay modelos. */
export function KeyNotice({ onConnect }: { onConnect: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-info/10 px-4 py-3 text-sm text-info">
      <KeyRoundIcon className="size-4 shrink-0" />
      <p className="min-w-0 flex-1 font-medium">
        Para elegir modelos conecta un proveedor. OpenRouter tiene modelos
        gratis.
      </p>
      <button
        type="button"
        onClick={onConnect}
        className="rounded-lg bg-foreground px-3 py-1.5 font-medium text-background transition-opacity hover:opacity-85"
      >
        Conectar proveedor
      </button>
    </div>
  )
}
