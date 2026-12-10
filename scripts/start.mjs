// npm start: builds the frontend and runs the app the way Render does (RUN1). One server on
// port 8000 serves the built frontend and the API, runs the migrations as it starts, and uses
// Postgres and sign-in on Supabase with the three settings from .env (RUN2). Its migrations change
// the real database. Without the settings it refuses to start and names what is missing (RUN4).
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const settings = join(root, '.env')

if (existsSync(settings)) process.loadEnvFile(settings)
delete process.env.AUTH_MODE // never local sign-in here

const run = (command, args) =>
  spawnSync(command, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' })

const build = run('npm', ['run', 'build', '--workspace', 'frontend'])
if (build.status !== 0) process.exit(build.status ?? 1)

const server = run('uv', [
  'run',
  'uvicorn',
  'app.main:app',
  '--app-dir',
  'backend',
  '--host',
  '127.0.0.1',
  '--port',
  '8000',
])
process.exit(server.status ?? 1)
