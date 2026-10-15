import type { NextConfig } from "next"
import path from "node:path"

// La raíz del monorepo: node_modules (plano) y packages/agent viven ahí.
const ROOT = path.join(process.cwd(), "..", "..")

const nextConfig: NextConfig = {
  // Electron arranca este servidor (.next/standalone/server.js) dentro de la app.
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: true,
  // El motor (packages/agent) se publica como TypeScript: Next lo compila.
  transpilePackages: ["@may-o/agent"],
  // Los prompts y las descripciones de herramientas del motor son .md, y el
  // CHANGELOG que se muestra tras actualizar también.
  turbopack: {
    root: ROOT,
    rules: {
      "*.md": {
        loaders: [path.join(process.cwd(), "scripts", "md-loader.cjs")],
        as: "*.js"
      }
    }
  },
  // En el monorepo Next rastrea desde la raíz: el servidor queda en
  // .next/standalone/apps/desktop (scripts/prepare-standalone.mjs deja un
  // server.js de entrada en .next/standalone).
  outputFileTracingRoot: ROOT,
  // Algún `process.cwd()` del agente hace que Next rastree el proyecto entero
  // (.git, .env, src/, release/…) y lo copie a .next/standalone, que va dentro
  // del instalador. El servidor solo necesita su código compilado y node_modules.
  outputFileTracingExcludes: {
    "*": [
      ".git/**",
      ".env*",
      "app/**",
      "src/**",
      "docs/**",
      "plugins/**",
      "release/**",
      "vendor/**",
      "dist-electron/**",
      "*.md",
      "*.tsbuildinfo",
      "pnpm-workspace.yaml"
    ]
  },
  // El servidor de TypeScript que trae el motor (lsp/servers.ts): se arranca
  // como proceso aparte, así que Next no lo ve al rastrear.
  outputFileTracingIncludes: {
    "*": ["../../node_modules/typescript-language-server/**"]
  },
  images: {
    formats: ["image/avif", "image/webp"]
  }
}

export default nextConfig
