/*
 * Compila `mayo` a un solo archivo (dist/mayo.js). El motor llega como
 * TypeScript con .md (node_modules/@may-o/agent): va dentro del paquete; el
 * resto de dependencias se quedan en node_modules.
 *
 * Uso: node scripts/build.mjs [--watch]
 */
import * as esbuild from "esbuild"
import { readFileSync } from "node:fs"

const pkg = JSON.parse(readFileSync("package.json", "utf8"))

/** Todo lo de node_modules queda afuera, salvo el motor. */
const externals = {
  name: "externals",
  setup(build) {
    build.onResolve({ filter: /^[^./]/ }, (args) => {
      if (args.path.startsWith("@may-o/agent")) return null
      return { path: args.path, external: true }
    })
  }
}

const options = {
  entryPoints: ["src/main.tsx"],
  outfile: "dist/mayo.js",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  jsx: "automatic",
  loader: { ".md": "text" },
  plugins: [externals],
  banner: { js: "#!/usr/bin/env node" },
  define: { __MAYO_VERSION__: JSON.stringify(pkg.version) },
  sourcemap: "linked",
  logLevel: "info"
}

if (process.argv.includes("--watch")) {
  const context = await esbuild.context(options)
  await context.watch()
} else {
  await esbuild.build(options)
}
