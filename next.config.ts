import type { NextConfig } from "next"
import path from "node:path"

const nextConfig: NextConfig = {
  // Electron arranca este servidor (.next/standalone/server.js) dentro de la app.
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: true,
  // Los prompts y las descripciones de herramientas del agente son .md (src/agent).
  turbopack: {
    rules: {
      "*.md": {
        loaders: [path.join(process.cwd(), "scripts", "md-loader.cjs")],
        as: "*.js"
      }
    }
  },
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
  images: {
    formats: ["image/avif", "image/webp"]
  }
}

export default nextConfig
