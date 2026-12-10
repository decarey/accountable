// npm run dev: starts the backend and the frontend together. Plain Node, so it works
// the same on Mac, Linux and Windows.
//
// It always runs locally (RUN1): the local SQLite file and the made-up teammates (AU6), with the
// Supabase settings taken out of the environment, so it never touches Supabase whatever .env holds.
import concurrently from 'concurrently'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const apiPort = process.env.API_PORT ?? '8000'

const env = { ...process.env, AUTH_MODE: 'local' }
for (const name of ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'DATABASE_URL']) delete env[name]
env.DATABASE_URL = `sqlite:///${join(root, 'data', 'accountable.db').replaceAll('\\', '/')}`

const { result } = concurrently(
  [
    {
      name: 'api',
      prefixColor: 'green',
      command: `uv run uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port ${apiPort} --reload --reload-dir backend/app`,
      env,
    },
    { name: 'web', prefixColor: 'cyan', command: 'npm run dev --workspace frontend' },
  ],
  { killOthersOn: ['failure', 'success'], restartTries: 0 },
)

result.catch(() => process.exit(1))
