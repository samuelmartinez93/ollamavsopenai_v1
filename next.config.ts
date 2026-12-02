import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  turbopack: {
    ignoreIssue: [
      // boopface reintenta cargar sus skins con un import() de URL dinámica que
      // Turbopack no puede resolver. Solo se usa si falla la primera carga, que
      // es un import() normal y sí se empaqueta.
      { path: /boopface[\\/]src[\\/]boopface-skins\.js/ },
    ],
  },
}

export default nextConfig
