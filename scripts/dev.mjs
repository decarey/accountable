// npm run dev: starts the backend and the frontend together. Plain Node, so it works
// the same on Mac, Linux and Windows.
import concurrently from 'concurrently'

const apiPort = process.env.API_PORT ?? '8000'

const { result } = concurrently(
  [
    {
      name: 'api',
      prefixColor: 'green',
      command: `uv run uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port ${apiPort} --reload --reload-dir backend/app`,
    },
    { name: 'web', prefixColor: 'cyan', command: 'npm run dev --workspace frontend' },
  ],
  { killOthersOn: ['failure', 'success'], restartTries: 0 },
)

result.catch(() => process.exit(1))
