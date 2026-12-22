/**
 * Assemble the single Vercel deployment output.
 *
 * The main application (frontend) and the System Administrator portal
 * (portals/admin) are built independently, then the admin build is nested
 * under frontend/dist/admin so the deployment serves:
 *
 *   /            -> main Hyley application
 *   /admin/*     -> System Administrator portal (SPA, /admin base)
 *
 * Vercel rewrites in vercel.json route /admin and every /admin/* deep link
 * (including refresh) to /admin/index.html.
 */
import { cp, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const adminDist = path.join(repoRoot, 'portals', 'admin', 'dist')
const target = path.join(repoRoot, 'frontend', 'dist', 'admin')

await rm(target, { recursive: true, force: true })
await cp(adminDist, target, { recursive: true })

console.log(`Assembled admin portal into ${path.relative(repoRoot, target)}`)
