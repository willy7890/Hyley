import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // One React (and router) instance for every workspace the main app imports.
    dedupe: ['react', 'react-dom', 'react-router-dom'],
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      '@shared': path.resolve(import.meta.dirname, '../portals/shared/src'),
      '@client': path.resolve(import.meta.dirname, '../portals/client/src'),
      '@legal': path.resolve(import.meta.dirname, '../portals/legal-official/src'),
      '@user-platform': path.resolve(import.meta.dirname, '../portals/user-platform/src'),
    },
  },
  server: {
    port: 3000,
    strictPort: true,
    host: true,
  },
  preview: {
    port: 3000,
    strictPort: true,
    host: true,
  },
  build: { outDir: 'dist', sourcemap: true },
})
