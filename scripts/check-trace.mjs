// Spec traceability (PLAN 4.5).
//   node scripts/check-trace.mjs            fails on a test citing an unknown ID; reports uncovered IDs
//   node scripts/check-trace.mjs --strict   also fails on any spec ID with no test and no manual entry
//
// Spec IDs: every backticked ID in docs/spec.md, such as `R4`, `A13` or `F-ORG1`.
// Test IDs: pytest `@pytest.mark.spec("R4", "R5")`; Vitest and Playwright titles that start with `[R4]`.
// Manual IDs: scripts/trace-manual.json, for IDs proven by the manual walk or recorded in docs/DECISIONS.md.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, relative, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const strict = process.argv.includes('--strict')
const ID = /^(?:F-)?[A-Z]{1,5}\d+$/

function walk(dir, accept, out = []) {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    if (
      [
        'node_modules',
        '.venv',
        'dist',
        '__pycache__',
        'test-results',
        'playwright-report',
      ].includes(name)
    )
      continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, accept, out)
    else if (accept(name)) out.push(path)
  }
  return out
}

// 1. IDs the spec defines.
const spec = readFileSync(join(root, 'docs', 'spec.md'), 'utf8')
const specIds = new Set()
for (const match of spec.matchAll(/`([^`\s]+)`/g)) if (ID.test(match[1])) specIds.add(match[1])
// The spec's own header cites `R4` and `A13` as examples; they are real IDs too.

// 2. IDs the tests cite.
const cited = new Map() // id -> [files]
function cite(id, file) {
  if (!cited.has(id)) cited.set(id, new Set())
  cited.get(id).add(relative(root, file))
}

for (const file of walk(join(root, 'backend', 'tests'), (n) => n.endsWith('.py'))) {
  const text = readFileSync(file, 'utf8')
  for (const m of text.matchAll(/mark\.spec\(([^)]*)\)/g))
    for (const id of m[1].matchAll(/["']([^"']+)["']/g)) cite(id[1], file)
}

const titlePattern = /\b(?:it|test)(?:\.\w+)*(?:\.each\([^)]*\))?\(\s*[`'"]\[([^\]]+)\]/g
const jsFiles = [
  ...walk(join(root, 'frontend', 'src'), (n) => /\.(test|spec)\.tsx?$/.test(n)),
  ...walk(join(root, 'e2e'), (n) => /\.(test|spec)\.ts$/.test(n)),
]
for (const file of jsFiles) {
  const text = readFileSync(file, 'utf8')
  for (const m of text.matchAll(titlePattern))
    for (const id of m[1].split(',')) cite(id.trim(), file)
}

// 3. IDs proven by hand or by the decisions file.
const manualPath = join(root, 'scripts', 'trace-manual.json')
const manual = existsSync(manualPath) ? JSON.parse(readFileSync(manualPath, 'utf8')) : {}

// Report.
const unknown = [...cited.keys()].filter((id) => !specIds.has(id))
const unknownManual = Object.keys(manual).filter((id) => !specIds.has(id))
const uncovered = [...specIds].filter((id) => !cited.has(id) && !(id in manual))

console.log(
  `Spec IDs: ${specIds.size}. Covered by tests: ${[...specIds].filter((id) => cited.has(id)).length}. ` +
    `Manual or decided: ${Object.keys(manual).length}. Not yet covered: ${uncovered.length}.`,
)

let failed = false
if (unknown.length) {
  failed = true
  console.error(`\nTests cite IDs that are not in docs/spec.md: ${unknown.join(', ')}`)
  for (const id of unknown) console.error(`  ${id}: ${[...cited.get(id)].join(', ')}`)
}
if (unknownManual.length) {
  failed = true
  console.error(
    `\nscripts/trace-manual.json has IDs that are not in docs/spec.md: ${unknownManual.join(', ')}`,
  )
}
if (uncovered.length) {
  const message = `\nNo test and no manual entry yet: ${uncovered.join(' ')}`
  if (strict) {
    failed = true
    console.error(message)
  } else {
    console.log(message)
  }
}
process.exit(failed ? 1 : 0)
