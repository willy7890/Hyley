import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

export default defineConfig({
  // The System Administrator portal is served under /admin on the main
  // deployment (hyley.vercel.app/admin). Assets therefore resolve from
  // /admin/assets/... so they never collide with the main application build.
  // A standalone admin deployment can override this with ADMIN_BASE_PATH=/.
  base: process.env.ADMIN_BASE_PATH || "/admin/",
  plugins: [react(), tailwindcss()],
  server: {
    port: 3011,
    host: true,
    strictPort: true,
  },
  preview: {
    port: 3011,
    host: true,
    strictPort: true,
  },
  build: {
    outDir: "dist",
    sourcemap: true,
  },
  resolve: {
    alias: {
      "@": "/src",
    },
  },
})