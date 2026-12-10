// npm test: static checks, then every test, in order. Stops at the first failure.
// With --quick (npm run check:quick), the end-to-end tests are left out.
// Unit test coverage must be at least 80% (pyproject.toml and frontend/vite.config.ts set it).
// Everything runs against its own database (see e2e/playwright.config.ts and backend/tests/conftest.py).
// What each step printed, and each test runner's own report, are kept in `test-reports/<run>/`,
// with a summary of the run. That folder is not committed.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runSteps } from './run-steps.mjs'
import { summarize } from './summarize-tests.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function git(...args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' })
  return result.status === 0 ? result.stdout.trim() : ''
}

const KEEP_RUNS = 10

const sha = git('rev-parse', '--short', 'HEAD') || 'no-git'
const started = new Date()
const stamp = started.toISOString().replace(/[:.]/g, '-').slice(0, 19)
const dir = join(root, 'test-reports', `${stamp}-${sha}`)
mkdirSync(dir, { recursive: true })

const quick = process.argv.includes('--quick')

const steps = [
  ['ESLint (including the feature boundaries)', 'npx', ['eslint', '.']],
  ['Prettier', 'npx', ['prettier', '--check', '.']],
  ['TypeScript (frontend)', 'npm', ['run', 'typecheck', '--workspace', 'frontend']],
  ['TypeScript (e2e)', 'npx', ['tsc', '-p', 'e2e']],
  ['ruff', 'uv', ['run', 'ruff', 'check', 'backend']],
  ['ruff format', 'uv', ['run', 'ruff', 'format', '--check', 'backend']],
  ['pyright', 'uv', ['run', 'pyright']],
  ['ty', 'uv', ['run', 'ty', 'check', 'backend']],
  ['Generated API types are current', 'node', ['scripts/gen-types.mjs', '--check']],
  ['Spec traceability (every ID has proof)', 'node', ['scripts/check-trace.mjs', '--strict']],
  [
    'pytest, with coverage',
    'uv',
    [
      'run',
      'pytest',
      '-q',
      `--junitxml=${join(dir, 'pytest.xml')}`,
      '--cov',
      '--cov-report=term',
      '--cov-report=html',
    ],
  ],
  [
    'Vitest, with coverage',
    'npm',
    [
      'run',
      'test',
      '--workspace',
      'frontend',
      '--',
      '--coverage',
      '--reporter=default',
      '--reporter=junit',
      `--outputFile.junit=${join(dir, 'vitest.xml')}`,
    ],
  ],
  ['Every unit test under a second (QB6)', 'node', ['scripts/check-test-speed.mjs', dir]],
  [
    'Playwright',
    'npx',
    ['playwright', 'test', '--config', 'e2e/playwright.config.ts'],
    { TEST_REPORT_DIR: dir },
  ],
].filter(([title]) => !(quick && title === 'Playwright'))
const { results, code } = await runSteps(steps, { logDir: join(dir, 'logs') })

// The screenshots the specs take are written to test-results/screens, which the next run replaces.
const screens = join(root, 'test-results', 'screens')
if (existsSync(screens)) cpSync(screens, join(dir, 'screens'), { recursive: true })

summarize({
  dir,
  steps: results,
  planned: steps.length,
  meta: {
    commit: sha,
    branch: git('rev-parse', '--abbrev-ref', 'HEAD'),
    uncommittedChanges: git('status', '--porcelain') !== '',
    startedAt: started.toISOString(),
    node: process.version,
    platform: `${process.platform} ${process.arch}`,
  },
})
writeFileSync(join(root, 'test-reports', 'latest.txt'), `${dir}\n`)

// Folder names start with the date, so sorting them puts the oldest first.
const runs = readdirSync(join(root, 'test-reports'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort()
for (const old of runs.slice(0, Math.max(0, runs.length - KEEP_RUNS))) {
  rmSync(join(root, 'test-reports', old), { recursive: true, force: true })
}
console.log(`\nTest report: ${join(dir, 'index.html')}`)

if (code === 0) console.log('\n✔ All checks and tests passed')
process.exit(code)
