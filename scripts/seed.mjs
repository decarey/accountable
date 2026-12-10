// npm run seed: resets the database to the sample data, after asking.
//   npm run seed                 asks first, backs up, then resets
//   npm run seed -- --yes        skips the question
//   npm run seed -- --large      adds about 5,000 organizations, contacts and deals
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
// RUN1: the reset ignores the Supabase settings, and refuses a Postgres database itself (RS1).
const env = { ...process.env, PYTHONPATH: join(root, 'backend') }
delete env.SUPABASE_URL
delete env.SUPABASE_PUBLISHABLE_KEY
const result = spawnSync('uv', ['run', 'python', '-m', 'app.seed', ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env,
})
process.exit(result.status ?? 1)
