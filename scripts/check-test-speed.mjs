// QB6: every unit test, pytest and Vitest, runs in under a second on a developer's computer, since
// CI runs on a much slower machine. Reads the JUnit files `npm test` writes and fails on any test
// over the limit. On CI (CI=true) it only reports them, as that machine is slower.
//   node scripts/check-test-speed.mjs <report folder>
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const LIMIT_SECONDS = 1
const dir = process.argv[2]
if (!dir) {
  console.error('Usage: node scripts/check-test-speed.mjs <report folder>')
  process.exit(2)
}

/** Each <testcase> in a JUnit file, with its name and how long it took. */
function slowTests(xml, limit = LIMIT_SECONDS) {
  const slow = []
  for (const match of xml.matchAll(/<testcase\b([^>]*)>/g)) {
    const attributes = Object.fromEntries(
      [...match[1].matchAll(/(\w+)="([^"]*)"/g)].map(([, key, value]) => [key, value]),
    )
    const seconds = Number(attributes.time)
    if (seconds > limit)
      slow.push({ name: `${attributes.classname} > ${attributes.name}`, seconds })
  }
  return slow
}

const slow = []
for (const file of ['pytest.xml', 'vitest.xml']) {
  const path = join(dir, file)
  if (!existsSync(path)) {
    console.error(`No ${file} in ${dir}: run the unit tests first.`)
    process.exit(2)
  }
  slow.push(...slowTests(readFileSync(path, 'utf8')))
}

if (slow.length === 0) {
  console.log(`Every unit test ran in under ${LIMIT_SECONDS} s.`)
  process.exit(0)
}
for (const { name, seconds } of slow.sort((a, b) => b.seconds - a.seconds)) {
  console.log(`${seconds.toFixed(2)} s  ${name}`)
}
const onCi = process.env.CI === 'true'
console.log(
  `${slow.length} unit test${slow.length === 1 ? '' : 's'} took over ${LIMIT_SECONDS} s` +
    (onCi ? ' (reported only, on CI).' : '. Make them faster (QB6).'),
)
process.exit(onCi ? 0 : 1)
