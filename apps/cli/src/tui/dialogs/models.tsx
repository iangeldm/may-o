import { Box, Text, useInput } from "ink"
import { useEffect, useMemo, useState } from "react"
import { type Catalog, type ModelEntry, toggleFavorite } from "../../catalog"
import { readConfig } from "../../config"
import { useTheme } from "../theme"
import { Dialog } from "../ui/dialog"
import { Select, type SelectItem } from "../ui/select"
import { Spinner } from "../ui/toast"

/*
 * /models: todos los modelos a los que llegas (tu cuenta, tus claves, tus
 * locales), con Favoritos y Recientes arriba. Se escribe para buscar;
 * ctrl+f marca favorito, ctrl+n conecta otro proveedor, ctrl+r vuelve a
 * pedir las listas. Si escribes un id que no está («ollama:qwen3»), se puede
 * usar igual.
 */

const VIA: Record<ModelEntry["via"], string> = {
  account: "cuenta",
  key: "tu clave",
  local: "local"
}

export function ModelsDialog({
  current,
  load,
  chain,
  onChoose,
  onConnect,
  onClose
}: {
  current: string | null
  /** De dónde salen (este equipo o el servidor conectado). */
  load: (refresh: boolean) => Promise<Catalog>
  /** /fallback: la cadena de respaldo (Enter agrega o quita, en orden). */
  chain?: string[]
  onChoose: (id: string) => void
  onConnect: () => void
  onClose: () => void
}) {
  const theme = useTheme()
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [refresh, setRefresh] = useState(0)
  const [favorites, setFavorites] = useState(() => readConfig().favorites ?? [])
  const [query, setQuery] = useState("")

  useEffect(() => {
    let alive = true
    setCatalog(null)
    void load(refresh > 0)
      .then((found) => {
        if (alive) setCatalog(found)
      })
      .catch((error: Error) => {
        if (alive)
          setCatalog({ models: [], failed: [error.message], signedIn: false })
      })
    return () => {
      alive = false
    }
  }, [refresh])

  useInput((_input, key) => {
    if (key.escape) onClose()
  })

  const items = useMemo(() => {
    if (!catalog) return []
    const recent = (readConfig().recent ?? []).filter(
      (id) => !favorites.includes(id)
    )
    const byId = new Map(catalog.models.map((model) => [model.id, model]))
    const item = (model: ModelEntry, group: string): SelectItem<string> => ({
      key: `${group}:${model.id}`,
      title: model.name,
      description: model.id === current ? "· ahora" : undefined,
      group,
      tag: model.free ? "Gratis" : VIA[model.via],
      tagTone: model.free ? "success" : "muted",
      mark: chain
        ? chain.includes(model.id)
          ? `${chain.indexOf(model.id) + 1}`
          : undefined
        : favorites.includes(model.id)
          ? "★"
          : undefined,
      markTone: chain ? "info" : "warning",
      search: `${model.id} ${model.provider}`,
      value: model.id
    })
    const pinned = (ids: string[], group: string) =>
      ids.flatMap((id) => {
        const model = byId.get(id)
        return model ? [item(model, group)] : []
      })
    const rest = [...catalog.models]
      .sort(
        (a, b) =>
          a.provider.localeCompare(b.provider) ||
          Number(b.free) - Number(a.free) ||
          a.name.localeCompare(b.name)
      )
      .map((model) => item(model, model.provider))
    const all = [
      ...(chain ? pinned(chain, "En la cadena, en orden") : []),
      ...pinned(favorites, "Favoritos"),
      ...pinned(recent.slice(0, 5), "Recientes"),
      ...rest
    ]
    // Un id escrito a mano que no está en la lista.
    const typed = query.trim()
    if (/^[a-z0-9-]+:\S+$/i.test(typed) && !byId.has(typed)) {
      all.unshift({
        key: `typed:${typed}`,
        title: `Usar «${typed}»`,
        description: "aunque no esté en la lista",
        value: typed
      })
    }
    return all
  }, [catalog, favorites, current, query, chain])

  const failed = catalog?.failed ?? []
  return (
    <Dialog
      title={chain ? "Modelos de respaldo" : "Modelos"}
      width={84}
      keys={[
        ["enter", chain ? "agregar o quitar" : "usar"],
        ["ctrl+f", "favorito"],
        ["ctrl+n", "conectar"],
        ["ctrl+r", "actualizar"]
      ]}
    >
      {chain && (
        <Box marginBottom={1}>
          <Text color={theme.muted}>
            Si el modelo falla (caído, sin cupo), mayo sigue con estos en orden,
            solo por ese turno.
          </Text>
        </Box>
      )}
      {!catalog ? (
        <Text color={theme.muted}>
          <Spinner color={theme.muted} /> Buscando los modelos de tus
          conexiones…
        </Text>
      ) : (
        <>
          <Select
            items={items}
            height={14}
            placeholder="Busca un modelo o escribe proveedor:modelo"
            empty={
              catalog.models.length === 0
                ? "Todavía no hay modelos: conecta un proveedor (ctrl+n) o entra con tu cuenta."
                : "Ningún modelo se llama así."
            }
            onQuery={setQuery}
            onSelect={(chosen) => onChoose(chosen.value)}
            actions={[
              {
                ctrl: "f",
                label: "favorito",
                run: (chosen) =>
                  chosen && setFavorites(toggleFavorite(chosen.value))
              },
              { ctrl: "n", label: "conectar", run: onConnect },
              {
                ctrl: "r",
                label: "actualizar",
                run: () => setRefresh((n) => n + 1)
              }
            ]}
          />
          {failed.length > 0 && (
            <Text color={theme.warning}>
              No respondieron: {failed.join(", ")}.
            </Text>
          )}
        </>
      )}
    </Dialog>
  )
}
