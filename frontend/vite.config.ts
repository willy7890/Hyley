import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import net from 'net'
import { spawn, type ChildProcess } from 'child_process'

function canConnect(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port })
    const done = (ok: boolean) => { socket.destroy(); resolve(ok) }
    socket.setTimeout(400)
    socket.once('connect', () => done(true))
    socket.once('timeout', () => done(false))
    socket.once('error', () => done(false))
  })
}

/**
 * Dev only: ensure the Admin Portal dev server is running behind the
 * /admin proxy. Without this, `npm run dev` serves the main app on :3000
 * but every /admin request 502s (proxy target unreachable) unless the
 * developer remembered to start a second terminal. If an admin dev server
 * is already reachable on the target port (e.g. started manually), reuse
 * it. The child is stopped when the main dev server shuts down.
 */
function adminDevServerPlugin() {
  let child: ChildProcess | null = null
  return {
    name: 'hyley-admin-dev-server',
    apply: 'serve' as const,
    async configureServer(server: any) {
      const target = process.env.VITE_ADMIN_DEV_TARGET || 'http://localhost:3011'
      let host = '127.0.0.1'
      let port = 3011
      try {
        const url = new URL(target)
        host = url.hostname
        port = Number(url.port) || 3011
      } catch { /* fall through to defaults */ }
      if (await canConnect(port)) return // already running — reuse it
      if (!['127.0.0.1', 'localhost', '::1'].includes(host)) return // external target: don't spawn
      const adminRoot = path.resolve(import.meta.dirname, '../portals/admin')
      const viteBin = path.resolve(import.meta.dirname, '../node_modules/.bin/vite')
      console.log(`[hyley-admin] starting admin dev server on internal port ${port} (served at http://localhost:3000/admin/)`)
      child = spawn(viteBin, ['--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
        cwd: adminRoot,
        stdio: 'inherit',
        env: process.env,
      })
      const stop = () => { if (child && !child.killed) child.kill('SIGTERM') }
      process.once('exit', stop)
      server.httpServer?.once('close', stop)
      for (let i = 0; i < 40; i++) {
        if (await canConnect(port)) break
        await new Promise((r) => setTimeout(r, 500))
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), adminDevServerPlugin()],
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
    // The Admin Portal is always addressed as http://localhost:3000/admin/.
    // In development the main dev server proxies /admin to the admin app's
    // dev server (internal origin on :3011 — never exposed in the browser
    // URL, auto-started by adminDevServerPlugin above). Production/preview
    // serve the assembled admin build from dist/admin instead
    // (see scripts/assemble-web.mjs).
    proxy: {
      '/admin': {
        target: process.env.VITE_ADMIN_DEV_TARGET || 'http://localhost:3011',
        changeOrigin: true,
        ws: true,
      },
    },
  },
  preview: {
    port: 3000,
    strictPort: true,
    host: true,
    // Preview serves the assembled production build (scripts/assemble-web.mjs
    // nests the admin portal under dist/admin), so /admin must NOT be proxied.
    proxy: {},
  },
  build: { outDir: 'dist', sourcemap: true },
})
