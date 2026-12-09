// pre-commit (lefthook.yml): refuse the commit if what is staged holds a secret. The git-ignored
// .env can never be staged, so the keys kept there are never in the way.
import { spawnSync } from 'node:child_process'

const result = spawnSync(
  'gitleaks',
  ['git', '--pre-commit', '--staged', '--redact', '--no-banner', '--exit-code', '1'],
  { stdio: 'inherit' },
)
if (result.error) {
  console.error(
    'gitleaks is not installed, so the commit is refused. Install it with `brew install gitleaks` (Mac) or see https://github.com/gitleaks/gitleaks#installing',
  )
  process.exit(1)
}
if (result.status !== 0) {
  console.error('\ngitleaks found a secret in the staged changes. Take it out, then commit again.')
}
process.exit(result.status ?? 1)
