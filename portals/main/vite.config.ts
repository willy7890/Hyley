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
      '@shared': path.resolve(import.meta.dirname, '../shared/src'),
      '@client': path.resolve(import.meta.dirname, '../client/src'),
      '@legal': path.resolve(import.meta.dirname, '../legal-official/src'),
      '@user-platform': path.resolve(import.meta.dirname, '../user-platform/src'),
    },
  },
  server: { port: 3005, host: true },
  build: { outDir: 'dist', sourcemap: true },
})
