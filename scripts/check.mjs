// npm run check: the secret scan, then npm test (every static check and test, with unit test
// coverage of at least 80%). npm run check:quick passes --quick and leaves out the end-to-end tests.
// Stops at the first failure and exits non-zero.
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const quick = process.argv.includes('--quick')

function step(title, args) {
  console.log(`\n▶ ${title}`)
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' })
  if (result.status !== 0) {
    console.error(`\n✘ ${title} failed`)
    process.exit(result.status ?? 1)
  }
}

step('gitleaks (secrets in the history and the working files)', ['scripts/gitleaks.mjs'])
step(quick ? 'npm test, without the end-to-end tests' : 'npm test', [
  'scripts/test.mjs',
  ...(quick ? ['--quick'] : []),
])
console.log(`\n✔ npm run check${quick ? ':quick' : ''} passed`)
