import { PlusIcon } from "lucide-react"
import {
  SUGGESTED_SERVERS,
  type SuggestedServer
} from "@/libs/mcp/suggested-servers"

/** Sin conexiones: qué es MCP y dos servidores públicos para probar. */
export function ConnectionsEmpty({
  onUseServer
}: {
  onUseServer: (server: SuggestedServer) => void
}) {
  return (
    <div className="rounded-[28px] bg-sidebar p-3 md:p-4">
      <div className="px-3 pt-3 pb-5">
        <h2 className="font-heading text-xl font-semibold tracking-tight">
          Prueba con uno público
        </h2>
        <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted-foreground">
          MCP es un estándar para darle herramientas a la IA: buscar, consultar
          tus apps, actuar por ti. Las que cambian algo siempre te piden permiso
          antes.
        </p>
      </div>
      <ul className="grid gap-3 md:grid-cols-2">
        {SUGGESTED_SERVERS.map((server) => (
          <li key={server.url}>
            <button
              type="button"
              onClick={() => onUseServer(server)}
              className="group flex h-full w-full flex-col rounded-2xl bg-background p-4 text-left transition-shadow hover:shadow-sm"
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className="font-medium">{server.name}</span>
                <PlusIcon className="size-4 text-muted-foreground transition-colors group-hover:text-foreground" />
              </span>
              <span className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {server.description}
              </span>
              <span className="mt-3 truncate font-mono text-xs text-muted-foreground">
                {server.url}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
