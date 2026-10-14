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

  copyNodePty(context, resources)
}

/*
 * La terminal de Work (electron/terminals.ts) usa node-pty, que es nativo y
 * no va dentro de main.js. Va a resources/node_modules (fuera del asar: Node
 * lo encuentra subiendo desde app.asar) con solo lo de este sistema: lib/,
 * build/ (en Linux, lo compilado; en Windows, OpenConsole de ConPTY) y su
 * carpeta de prebuilds, sin los .pdb.
 */
function copyNodePty(context, resources) {
  const source = path.dirname(
    require.resolve("node-pty/package.json", {
      paths: [context.packager.projectDir]
    })
  )
  const target = path.join(resources, "node_modules", "node-pty")
  const platform = context.electronPlatformName
  const arch = { 0: "ia32", 1: "x64", 2: "armv7l", 3: "arm64" }[context.arch]
  rmSync(target, { recursive: true, force: true })
  for (const part of [
    "package.json",
    "lib",
    "build",
    path.join("prebuilds", `${platform}-${arch}`)
  ]) {
    const from = path.join(source, part)
    if (!existsSync(from)) continue
    cpSync(from, path.join(target, part), {
      recursive: true,
      dereference: true,
      filter: (file) => !/\.(pdb|map)$/.test(file)
    })
  }
  const native = ["build", "prebuilds"].some((dir) =>
    existsSync(path.join(target, dir))
  )
  if (!native) {
    throw new Error(
      `node-pty no tiene binario para ${platform}-${arch}: corre pnpm install (en Linux necesita compilarse).`
    )
  }
}
