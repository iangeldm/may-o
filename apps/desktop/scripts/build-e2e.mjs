/*
 * La compilación para las pruebas e2e (e2e/): igual que `pnpm build`, sin
 * preparar la voz, y con May-O Server en una dirección donde no hay nadie.
 * Así la app corre "sin conexión" con un modelo local falso (el de las
 * pruebas) y nunca toca tu cuenta ni producción.
 *
 * Uso: node scripts/build-e2e.mjs
 */
import { spawnSync } from "node:child_process"

const env = {
  ...process.env,
  NEXT_PUBLIC_API_URL: "http://127.0.0.1:4999",
  NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:47831",
  NEXT_PUBLIC_ENABLE_LOCAL_MODELS: "true"
}

for (const command of [
  "npx next build",
  "node scripts/prepare-standalone.mjs",
  "node scripts/build-electron.mjs"
]) {
  const result = spawnSync(command, { stdio: "inherit", shell: true, env })
  if (result.status !== 0) process.exit(result.status ?? 1)
}
