// Gives the end-to-end tests a fresh, seeded database of their own (data/e2e.db) before the backend starts.
// The old file and its backups are removed first, so each run starts clean and leaves no backups behind.
import { spawnSync } from 'node:child_process'
import { readdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dataDir = join(root, 'data')

try {
  for (const name of readdirSync(dataDir)) {
    if (name.startsWith('e2e.db')) rmSync(join(dataDir, name), { force: true })
  }
} catch {
  // no data folder yet
}

const databaseUrl = `sqlite:///${join(dataDir, 'e2e.db').replaceAll('\\', '/')}`
const result = spawnSync('node', [join(root, 'scripts', 'seed.mjs'), '--yes'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: databaseUrl },
})
process.exit(result.status ?? 1)
