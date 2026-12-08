// npm test: static checks, then every test, in order. Stops at the first failure.
// Everything runs against its own database (see e2e/playwright.config.ts and backend/tests/conftest.py).
import { runSteps } from './run-steps.mjs'

runSteps([
  ['ESLint (including the feature boundaries)', 'npx', ['eslint', '.']],
  ['Prettier', 'npx', ['prettier', '--check', '.']],
  ['TypeScript (frontend)', 'npm', ['run', 'typecheck', '--workspace', 'frontend']],
  ['TypeScript (e2e)', 'npx', ['tsc', '-p', 'e2e']],
  ['ruff', 'uv', ['run', 'ruff', 'check', 'backend']],
  ['ruff format', 'uv', ['run', 'ruff', 'format', '--check', 'backend']],
  ['pyright', 'uv', ['run', 'pyright']],
  ['Generated API types are current', 'node', ['scripts/gen-types.mjs', '--check']],
  ['Spec traceability (every ID has proof)', 'node', ['scripts/check-trace.mjs', '--strict']],
  ['pytest', 'uv', ['run', 'pytest', '-q']],
  ['Vitest', 'npm', ['run', 'test', '--workspace', 'frontend']],
  ['Playwright', 'npx', ['playwright', 'test', '--config', 'e2e/playwright.config.ts']],
])

console.log('\n✔ All checks and tests passed')
