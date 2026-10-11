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
  images: {
    formats: ["image/avif", "image/webp"]
  }
}

export default nextConfig
