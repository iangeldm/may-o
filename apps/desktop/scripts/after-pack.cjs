/*
 * Hook `afterPack` de electron-builder: copia el servidor de Next
 * (.next/standalone) a resources/standalone de la app empaquetada.
 *
 * No va en `extraResources` porque electron-builder deja fuera `node_modules`
 * y las carpetas que empiezan con punto (`.next`), y sin ellas el servidor no
 * arranca.
 */
const { cpSync, existsSync, rmSync } = require("node:fs")
const path = require("node:path")

exports.default = async function afterPack(context) {
  const source = path.join(context.packager.projectDir, ".next", "standalone")
  if (!existsSync(path.join(source, "server.js"))) {
    throw new Error("Falta .next/standalone/server.js: corre `pnpm build`.")
  }

  // En macOS los recursos van dentro del .app.
  const resources =
    context.electronPlatformName === "darwin"
      ? path.join(
          context.appOutDir,
          `${context.packager.appInfo.productFilename}.app`,
          "Contents",
          "Resources"
        )
      : path.join(context.appOutDir, "resources")
  const target = path.join(resources, "standalone")

  rmSync(target, { recursive: true, force: true })
  // Por si el rastreo de Next vuelve a traer el repo: nunca .git ni .env.
  cpSync(source, target, {
    recursive: true,
    dereference: true,
    filter: (file) => !/^\.(git|env)/.test(path.basename(file))
  })
}
