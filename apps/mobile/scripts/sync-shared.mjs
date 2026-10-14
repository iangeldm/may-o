/*
 * Copia la lógica pura de la web (../may-o/src) a esta app, en las mismas
 * rutas, para que los imports "@/..." sirvan igual en los dos proyectos.
 *
 * Uso: pnpm sync:shared   (o `--check` para solo avisar si hay diferencias)
 *
 * Los archivos copiados no se editan aquí: se cambian en la web y se vuelve a
 * sincronizar. Lo único que cambia al copiar: las variables NEXT_PUBLIC_* son
 * EXPO_PUBLIC_* (Expo solo incrusta esas).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const WEB = resolve(ROOT, "../may-o/src")
const APP = join(ROOT, "src")

const FILES = [
  "config/site.ts",
  "components/orb/libs/noise-glsl.ts",
  "components/orb/libs/plasma-shaders.ts",
  "types/action-result.ts",
  "types/profile.ts",
  "libs/api/create-api.ts",
  "libs/ai/efforts.ts",
  "libs/ai/messages.ts",
  "libs/ai/models.ts",
  "libs/ai/models.test.ts",
  "libs/ai/model-visibility.ts",
  "libs/ai/model-visibility.test.ts",
  "libs/ai/providers.ts",
  "libs/ai/providers.test.ts",
  "libs/ai/speed.ts",
  "libs/ai/speed.test.ts",
  "libs/ai/spend.ts",
  "libs/ai/spend.test.ts",
  "libs/commands.ts",
  "libs/commands.test.ts",
  "libs/format.ts",
  "libs/format.test.ts",
  "libs/skill-lint.ts",
  "libs/skill-lint.test.ts",
  "libs/mcp/types.ts",
  "libs/mcp/catalog.ts",
  "features/tools/libs/connection-status.ts",
  "features/tools/libs/connection-status.test.ts",
  "features/voice/types.ts",
  "features/voice/libs/speech-text.ts",
  "features/voice/libs/call-status.ts",
  "features/voice/libs/recognition.ts",
  "features/voice/libs/speech.test.ts",
  "features/plugins/types.ts",
  "features/plugins/hooks/use-plugin-draft.ts",
  "features/plugins/libs/to-plugin.ts",
  "features/plugins/libs/catalog.ts",
  "features/plugins/libs/filter-plugins.ts",
  "features/plugins/libs/filter-plugins.test.ts",
  "features/plugins/libs/draft.ts",
  "features/plugins/libs/draft.test.ts",
  "features/plugins/libs/manifest.ts",
  "features/plugins/libs/manifest.test.ts",
  "features/shell/types.ts",
  "features/skills/types.ts",
  "features/projects/types.ts",
  "features/projects/libs/file-types.ts",
  "features/projects/libs/file-types.test.ts",
  "features/chat/libs/pending-start.ts",
  "features/battle-ai/types.ts",
  "features/battle-ai/hooks/use-battle-lane.ts",
  "features/battle-ai/hooks/use-round-series.ts",
  "features/battle-ai/libs/answer-warning.ts",
  "features/battle-ai/libs/answer-warning.test.ts",
  "features/battle-ai/libs/chart.ts",
  "features/battle-ai/libs/chart.test.ts",
  "features/battle-ai/libs/instructions.ts",
  "features/battle-ai/libs/metrics.ts",
  "features/battle-ai/libs/metrics.test.ts",
  "features/battle-ai/libs/preview.ts",
  "features/battle-ai/libs/preview.test.ts",
  "features/battle-ai/libs/series.ts",
  "features/battle-ai/libs/series.test.ts",
  "features/battle-ai/libs/timeline.ts",
  "features/battle-ai/libs/timeline.test.ts",
  "features/user/libs/chat-archive.ts",
  "features/user/libs/chat-archive.test.ts",
  "features/tools/types.ts",
  "features/tools/libs/tool-names.ts",
  "features/tools/libs/tool-names.test.ts",
  "features/chat/types.ts",
  "features/chat/libs/artifacts.ts",
  "features/chat/libs/artifacts.test.ts",
  "features/chat/libs/message-blocks.ts",
  "features/chat/libs/messages.ts",
  "features/chat/libs/messages.test.ts",
  "features/chat/libs/share.ts",
  "features/chat/libs/share.test.ts",
  "features/chat/libs/usage.ts",
  "features/chat/libs/usage.test.ts"
]

const HEADER = (file) =>
  `// Copiado de may-o/src/${file} (scripts/sync-shared.mjs). No editar aquí.\n`

// Saltos de línea de Windows (git con autocrlf) no cuentan como cambio.
const lf = (text) => text.replaceAll("\r\n", "\n")

const check = process.argv.includes("--check")
const changed = []

for (const file of FILES) {
  const source = join(WEB, file)
  if (!existsSync(source)) {
    console.error(`Falta en la web: ${file}`)
    process.exitCode = 1
    continue
  }
  const text =
    HEADER(file) +
    lf(readFileSync(source, "utf8")).replaceAll("NEXT_PUBLIC_", "EXPO_PUBLIC_")
  const target = join(APP, file)
  const current = existsSync(target) ? lf(readFileSync(target, "utf8")) : null
  if (current === text) continue

  changed.push(file)
  if (check) continue
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, text)
}

if (check && changed.length > 0) {
  console.error(`Desactualizados:\n  ${changed.join("\n  ")}`)
  process.exitCode = 1
} else if (changed.length > 0) {
  console.log(`Sincronizados ${changed.length} archivos.`)
} else if (!process.exitCode) {
  console.log("Todo al día.")
}
