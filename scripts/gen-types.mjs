// Generates frontend/src/api/schema.d.ts from FastAPI's OpenAPI schema.
//   npm run types            write the file
//   node scripts/gen-types.mjs --check   fail if the committed file is stale
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const target = join(root, 'frontend', 'src', 'api', 'schema.d.ts')
const check = process.argv.includes('--check')
const shell = process.platform === 'win32'

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    shell,
    env: { ...process.env, PYTHONPATH: join(root, 'backend') },
  })
  if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout || `${command} failed\n`)
    process.exit(result.status ?? 1)
  }
  return result.stdout
}

const work = mkdtempSync(join(tmpdir(), 'accountable-types-'))
try {
  const schemaFile = join(work, 'openapi.json')
  // The app is imported, never started, so no database is touched.
  const schema = run('uv', [
    'run',
    'python',
    '-c',
    'import json; from app.main import app; print(json.dumps(app.openapi()))',
  ])
  writeFileSync(schemaFile, schema)

  const generated = join(work, 'schema.d.ts')
  run('npx', ['openapi-typescript', schemaFile, '-o', generated])
  const fresh = readFileSync(generated, 'utf8')

  if (check) {
    let current = ''
    try {
      current = readFileSync(target, 'utf8')
    } catch {
      // missing file counts as stale
    }
    if (current !== fresh) {
      console.error(
        'frontend/src/api/schema.d.ts is stale. Run `npm run types` and commit the result.',
      )
      process.exit(1)
    }
    console.log('frontend/src/api/schema.d.ts is current')
  } else {
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, fresh)
    console.log('Wrote frontend/src/api/schema.d.ts')
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}
