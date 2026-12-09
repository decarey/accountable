// npm run seed: resets the database to the sample data, after asking.
//   npm run seed                 asks first, backs up, then resets
//   npm run seed -- --yes        skips the question
//   npm run seed -- --large      adds about 5,000 organizations, contacts and deals
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const result = spawnSync('uv', ['run', 'python', '-m', 'app.seed', ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, PYTHONPATH: join(root, 'backend') },
})
process.exit(result.status ?? 1)
