// En el monorepo node_modules es plano (pnpm-workspace.yaml) y la raíz tiene
// React 19.3 (web y escritorio), mientras que React Native 0.86 trae su
// renderer para 19.2.3. Si `react-native` (que vive en la raíz) importara el
// React de la raíz, la app se cae con «Incompatible React versions». Aquí todo
// `react` y `react-dom` sale de apps/mobile/node_modules.
const path = require("node:path")
const { getDefaultConfig } = require("expo/metro-config")

const config = getDefaultConfig(__dirname)
const LOCAL = path.join(__dirname, "node_modules")
const PINNED = /^(react|react-dom)(\/.*)?$/

const resolveRequest = config.resolver.resolveRequest
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const next = resolveRequest ?? context.resolveRequest
  if (PINNED.test(moduleName)) {
    return next(
      { ...context, originModulePath: path.join(LOCAL, "index.js") },
      moduleName,
      platform
    )
  }
  return next(context, moduleName, platform)
}

module.exports = config
