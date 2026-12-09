// Claude Code Stop hook (.claude/settings.json): when the agent finishes a turn, run
// `npm run check:quick`. If it fails, block the stop once and send the failure back to fix.
// When the agent stops again after that (stop_hook_active), let it stop, so this can never loop.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const input = JSON.parse(readFileSync(0, 'utf8') || '{}')
if (input.stop_hook_active) process.exit(0)

const run = spawnSync('npm', ['run', 'check:quick'], {
  cwd: input.cwd || process.cwd(),
  encoding: 'utf8',
  shell: process.platform === 'win32',
  maxBuffer: 64 * 1024 * 1024,
})
if (run.status === 0) process.exit(0)

// The end of the output is where the failing step and its message are.
const ANSI_COLOUR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g')
const output = `${run.stdout ?? ''}${run.stderr ?? ''}`.replace(ANSI_COLOUR, '')
const tail = output.trim().split('\n').slice(-80).join('\n')
console.log(
  JSON.stringify({
    decision: 'block',
    reason: `npm run check:quick failed. Fix the cause (don't loosen a rule or skip a test), then finish.\n\n${tail}`,
  }),
)
