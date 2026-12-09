// A small helper: run commands one after another, print a heading for each, and stop at the first
// failure. Each step's output still goes to the terminal, and is also written to a log file.
import { spawn } from 'node:child_process'
import { createWriteStream, mkdirSync } from 'node:fs'
import { join } from 'node:path'

function slug(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function run(command, args, env, log) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      stdio: ['inherit', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
      env: { ...process.env, ...env },
    })
    const out = log ? createWriteStream(log) : null
    child.stdout.on('data', (chunk) => {
      process.stdout.write(chunk)
      out?.write(chunk)
    })
    child.stderr.on('data', (chunk) => {
      process.stderr.write(chunk)
      out?.write(chunk)
    })
    child.on('error', (error) => {
      out?.write(String(error))
      resolve(1)
    })
    child.on('close', (code) => {
      if (out) out.end(() => resolve(code ?? 1))
      else resolve(code ?? 1)
    })
  })
}

/**
 * Runs the steps in order. With `logDir`, each step's output is saved there as `NN-title.log`.
 * Returns what happened to each step, and stops at the first one that fails.
 */
export async function runSteps(steps, { logDir } = {}) {
  if (logDir) mkdirSync(logDir, { recursive: true })
  const results = []
  for (const [index, [title, command, args = [], env = {}]] of steps.entries()) {
    console.log(`\n▶ ${title}`)
    const file = logDir ? `${String(index + 1).padStart(2, '0')}-${slug(title)}.log` : null
    const started = Date.now()
    const status = await run(command, args, env, file ? join(logDir, file) : null)
    const result = {
      title,
      status: status === 0 ? 'passed' : 'failed',
      seconds: Math.round((Date.now() - started) / 100) / 10,
      log: file,
    }
    results.push(result)
    if (status !== 0) {
      console.error(`\n✖ ${title} failed`)
      return { results, failed: result, code: status }
    }
  }
  return { results, failed: null, code: 0 }
}
