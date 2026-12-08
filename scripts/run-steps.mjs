// A small helper: run commands one after another, print a heading for each, and stop at the first failure.
import { spawnSync } from 'node:child_process'

export function runSteps(steps) {
  for (const [title, command, args = [], env = {}] of steps) {
    console.log(`\n▶ ${title}`)
    const result = spawnSync(command, args, {
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: { ...process.env, ...env },
    })
    if (result.status !== 0) {
      console.error(`\n✖ ${title} failed`)
      process.exit(result.status ?? 1)
    }
  }
}
