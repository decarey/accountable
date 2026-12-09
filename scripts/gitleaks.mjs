// Secret scan (npm run check): every commit in the history, then every file git would commit now,
// tracked or new. Git-ignored files, such as .env where your own keys go, are never scanned, and
// .gitignore keeps them out of every commit.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const flags = ['--no-banner', '--redact', '--exit-code', '1']

function run(args) {
  const result = spawnSync('gitleaks', args, { cwd: root, stdio: 'inherit' })
  if (result.error) {
    console.error(
      'gitleaks is not installed. Install it with `brew install gitleaks` (Mac), or see https://github.com/gitleaks/gitleaks#installing',
    )
    process.exit(1)
  }
  return result.status ?? 1
}

// 1. The history.
if (run(['git', '.', ...flags]) !== 0) process.exit(1)

// 2. The working files git would commit: tracked, plus new files that are not ignored.
const listed = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  cwd: root,
  encoding: 'utf8',
})
if (listed.status !== 0) process.exit(1)
const files = listed.stdout.split('\0').filter((file) => file && existsSync(join(root, file)))

const copy = mkdtempSync(join(tmpdir(), 'accountable-gitleaks-'))
try {
  for (const file of files) cpSync(join(root, file), join(copy, file))
  console.log(`Scanning ${files.length} working files`)
  process.exitCode = run(['dir', copy, ...flags])
} finally {
  rmSync(copy, { recursive: true, force: true })
}
