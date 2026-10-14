/*
 * Genera la migración de May-O Server que carga (o actualiza) las extensiones
 * oficiales desde plugins/examples/*.yaml, para no escribir el seed a mano.
 *
 * Uso: node scripts/extensions-sql.mjs <archivo.sql> "<comentario de la versión>"
 *
 * La validación (manifiesto y formato v2 de las skills) la hacen los tests:
 * corre `pnpm test src/features/plugins` antes de generar.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parse } from "yaml"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const EXAMPLES = join(ROOT, "plugins", "examples")
const [output, note = "Extensiones oficiales."] = process.argv.slice(2)

if (!output) {
  console.error(
    'Uso: node scripts/extensions-sql.mjs <archivo.sql> "<comentario>"'
  )
  process.exit(1)
}

const rows = readdirSync(EXAMPLES)
  .filter((file) => file.endsWith(".yaml"))
  .sort()
  .map((file) => {
    const manifest = parse(readFileSync(join(EXAMPLES, file), "utf8"))
    // Lo mismo que completa parseManifest con sus valores por defecto.
    manifest.icon ??= "sparkles"
    manifest.mcp ??= []
    manifest.skills = (manifest.skills ?? []).map((skill) => ({
      ...skill,
      description: skill.description ?? "",
      files: skill.files ?? []
    }))
    const text = (value) => quote(String(value), "t")
    return `(
  ${text(manifest.slug)}, null, $t$May-O$t$, ${text(manifest.name)},
  ${text(manifest.description)},
  ${text(manifest.category)}, ${text(manifest.icon)}, ${text(manifest.version)},
  ${quote(JSON.stringify(manifest), "json")}::jsonb,
  $t$published$t$, true, now()
)`
  })

const sql = `-- May-O: ${note}
-- Generado con may-o-desktop/scripts/extensions-sql.mjs desde
-- plugins/examples/*.yaml. Si ya existían, se actualizan a la versión nueva
-- (quien las instaló ve "Actualizar" y conserva su copia hasta entonces).

insert into public.plugins
  (slug, author_id, author_name, name, description, category, icon, version, manifest, status, official, published_at)
values
${rows.join(",\n")}
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  category = excluded.category,
  icon = excluded.icon,
  version = excluded.version,
  manifest = excluded.manifest,
  status = excluded.status,
  official = true,
  author_name = excluded.author_name,
  review_note = null,
  updated_at = now(),
  published_at = coalesce(public.plugins.published_at, excluded.published_at);
`

writeFileSync(resolve(output), sql, "utf8")
console.log(`Escribí ${rows.length} extensiones en ${output}`)

/** Texto entre comillas de dólar ($t$…$t$); falla si el texto ya las trae. */
function quote(value, tag) {
  const mark = `$${tag}$`
  if (value.includes(mark)) throw new Error(`El texto contiene ${mark}`)
  return `${mark}${value}${mark}`
}
