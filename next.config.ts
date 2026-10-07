import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // Electron arranca este servidor (.next/standalone/server.js) dentro de la app.
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: true,
  images: {
    formats: ["image/avif", "image/webp"]
  }
}

export default nextConfig
