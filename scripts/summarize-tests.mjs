// Reads what one `npm test` run left in its report folder and writes `summary.json`, `summary.md`
// and an `index.html` that links to everything else. Plain Node, no packages.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const decode = (text) =>
  text
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&')

function attrs(text) {
  const found = {}
  for (const m of text.matchAll(/([\w:-]+)="([^"]*)"/g)) found[m[1]] = decode(m[2])
  return found
}

/** The test cases in a JUnit file (pytest and Vitest both write one). */
function readJunit(file) {
  if (!existsSync(file)) return null
  const xml = readFileSync(file, 'utf8')
  const cases = []
  for (const m of xml.matchAll(/<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)) {
    const a = attrs(m[1])
    const body = m[2] ?? ''
    const failure = body.match(/<(failure|error)\b([^>]*)>/)
    cases.push({
      name: a.classname ? `${a.classname} › ${a.name}` : a.name,
      seconds: Number(a.time ?? 0),
      status: failure ? 'failed' : /<skipped\b/.test(body) ? 'skipped' : 'passed',
      message: failure ? (attrs(failure[2]).message ?? '').slice(0, 400) : undefined,
      properties: Object.fromEntries(
        [...body.matchAll(/<property\b([^>]*?)\/>/g)].map((p) => {
          const pa = attrs(p[1])
          return [pa.name, pa.value]
        }),
      ),
    })
  }
  return cases
}

const PLAYWRIGHT_STATUS = { skipped: 'skipped', unexpected: 'failed', flaky: 'flaky' }
const ANSI_COLOUR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g')

/** One Playwright test, as the same shape the JUnit readers give. */
function playwrightCase(test, spec, trail) {
  const last = test.results?.[test.results.length - 1]
  return {
    name: [...trail, spec.title].join(' › '),
    file: spec.file,
    seconds: (last?.duration ?? 0) / 1000,
    status: PLAYWRIGHT_STATUS[test.status] ?? 'passed',
    message: last?.error?.message?.replace(ANSI_COLOUR, '').slice(0, 400),
    notes: (test.annotations ?? []).filter((n) => n.type === 'timing').map((n) => n.description),
  }
}

/** The tests in Playwright's JSON report, with the notes a test attached to itself. */
function readPlaywright(file) {
  if (!existsSync(file)) return null
  const report = JSON.parse(readFileSync(file, 'utf8'))
  const cases = []
  const walk = (suite, trail) => {
    const here = suite.title && !suite.file ? [...trail, suite.title] : trail
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) cases.push(playwrightCase(test, spec, here))
    }
    for (const child of suite.suites ?? []) walk(child, here)
  }
  for (const suite of report.suites ?? []) walk(suite, [])
  return cases
}

function tally(cases) {
  if (!cases) return null
  const count = (status) => cases.filter((c) => c.status === status).length
  return {
    total: cases.length,
    passed: count('passed'),
    failed: count('failed'),
    flaky: count('flaky'),
    skipped: count('skipped'),
    seconds: Math.round(cases.reduce((sum, c) => sum + c.seconds, 0) * 10) / 10,
  }
}

const escape = (text) =>
  String(text).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  )

/** The spec-trace line the traceability step printed, if it ran. */
function readTrace(dir, steps) {
  const step = steps.find((s) => s.title.startsWith('Spec traceability'))
  if (!step?.log || !existsSync(join(dir, 'logs', step.log))) return null
  return readFileSync(join(dir, 'logs', step.log), 'utf8').match(/Spec IDs:.*/)?.[0] ?? null
}

/** Speed figures the tests measured and attached (QB1 in pytest, QB2 in Playwright). */
function timingsOf(pytest, playwright) {
  return [
    ...pytest
      .filter((c) => c.properties.timing_ms)
      .map((c) => ({ test: c.name, ms: Number(c.properties.timing_ms), budgetMs: 100 })),
    ...playwright.flatMap((c) => c.notes.map((note) => ({ test: c.name, note }))),
  ]
}

const timingText = (t) => t.note ?? `${t.test}: ${t.ms} ms (budget ${t.budgetMs} ms)`
const firstLine = (text) => (text ?? '').split('\n')[0]

/** A heading and its lines, or nothing when there are no lines. */
function mdSection(title, lines) {
  return lines.length ? [`## ${title}\n`, ...lines, ''] : []
}

function markdownOf(summary, notRun) {
  const { passed, steps, suites, trace, failures, slowest, timings } = summary
  const row = (name, t) =>
    t
      ? `| ${name} | ${t.total} | ${t.passed} | ${t.failed} | ${t.skipped + t.flaky} | ${t.seconds} s |`
      : `| ${name} | not run | | | | |`
  const uncommitted = summary.uncommittedChanges ? ' (with uncommitted changes)' : ''
  return [
    `# Test run ${passed ? 'passed' : 'FAILED'}`,
    '',
    `- Commit: \`${summary.commit}\` on \`${summary.branch}\`${uncommitted}`,
    `- Started: ${summary.startedAt}`,
    `- ${summary.platform}, Node ${summary.node}`,
    trace ? `- ${trace}` : null,
    '',
    '## Tests',
    '',
    '| Suite | Tests | Passed | Failed | Skipped or flaky | Time in tests |',
    '| --- | --- | --- | --- | --- | --- |',
    row('pytest', suites.pytest),
    row('Vitest', suites.vitest),
    row('Playwright', suites.playwright),
    '',
    '## Steps',
    '',
    '| Step | Result | Time | Output |',
    '| --- | --- | --- | --- |',
    ...steps.map((s) => `| ${s.title} | ${s.status} | ${s.seconds} s | logs/${s.log} |`),
    notRun > 0 ? `\n${notRun} later step(s) did not run because an earlier one failed.` : null,
    '',
    ...mdSection(
      'Failures',
      failures.map((f) => {
        const message = f.message ? `\n  \`${firstLine(f.message)}\`` : ''
        return `- **${f.suite}**: ${f.name}${message}`
      }),
    ),
    ...mdSection(
      'Speed figures measured by the tests',
      timings.map((t) => `- ${timingText(t)}`),
    ),
    ...mdSection(
      'Slowest Playwright tests',
      slowest.map((s) => `- ${s.seconds} s: ${s.name}`),
    ),
  ]
    .filter((line) => line !== null)
    .join('\n')
}

/** A heading and a list, or nothing when the list is empty. */
function htmlList(title, tag, items) {
  if (!items.length) return ''
  return `<h2>${title}</h2><${tag}>${items.map((item) => `<li>${item}`).join('')}</${tag}>`
}

function suiteRow([name, t]) {
  if (!t) return `<tr><td>${name}<td colspan="5">not run</tr>`
  return `<tr><td>${name}<td>${t.total}<td>${t.passed}<td class="${t.failed ? 'bad' : ''}">${t.failed}<td>${t.skipped + t.flaky}<td>${t.seconds} s</tr>`
}

function htmlOf(dir, summary) {
  const { passed, steps, suites, trace, failures, slowest, timings } = summary
  const link = (path, text) => (existsSync(join(dir, path)) ? `<a href="${path}">${text}</a>` : '')
  const links = [
    link('playwright-html/index.html', 'Playwright report'),
    link('screens', 'Screenshots'),
    link('playwright-artifacts', 'Traces and per-test screenshots'),
    link('summary.md', 'summary.md'),
    link('summary.json', 'summary.json'),
    link('logs', 'Step logs'),
  ]
  const result = passed ? 'passed' : 'FAILED'
  const uncommitted = summary.uncommittedChanges ? ' (uncommitted changes)' : ''
  return `<!doctype html><meta charset="utf-8"><title>Test run ${escape(summary.commit)}</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:60rem;margin:2rem auto;padding:0 1rem;color:#073b4c}
table{border-collapse:collapse;width:100%;margin:.5rem 0 1.5rem}td,th{text-align:left;padding:.35rem .6rem;border-bottom:1px solid #cdd8db}
.ok{color:#037c5d}.bad{color:#c43a5b}code{background:#f0f4f5;padding:.1rem .3rem;border-radius:4px}</style>
<h1 class="${passed ? 'ok' : 'bad'}">Test run ${result}</h1>
<p>Commit <code>${escape(summary.commit)}</code> on <code>${escape(summary.branch)}</code>${uncommitted}, ${escape(summary.startedAt)}.${trace ? ` ${escape(trace)}` : ''}</p>
<p>${links.filter(Boolean).join(' · ')}</p>
<h2>Tests</h2><table><tr><th>Suite<th>Tests<th>Passed<th>Failed<th>Skipped or flaky<th>Time</tr>
${Object.entries(suites).map(suiteRow).join('\n')}</table>
<h2>Steps</h2><table><tr><th>Step<th>Result<th>Time<th>Output</tr>
${steps.map((s) => `<tr><td>${escape(s.title)}<td class="${s.status === 'passed' ? 'ok' : 'bad'}">${s.status}<td>${s.seconds} s<td><a href="logs/${escape(s.log)}">log</a></tr>`).join('\n')}</table>
${htmlList(
  'Failures',
  'ul',
  failures.map(
    (f) => `<b>${f.suite}</b>: ${escape(f.name)}<br><code>${escape(firstLine(f.message))}</code>`,
  ),
)}
${htmlList(
  'Speed figures measured by the tests',
  'ul',
  timings.map((t) => escape(timingText(t))),
)}
${htmlList(
  'Slowest Playwright tests',
  'ol',
  slowest.map((s) => `${s.seconds} s: ${escape(s.name)}`),
)}
`
}

export function summarize({ dir, steps, planned, meta }) {
  const pytest = readJunit(join(dir, 'pytest.xml'))
  const vitest = readJunit(join(dir, 'vitest.xml'))
  const playwright = readPlaywright(join(dir, 'playwright.json'))
  const suites = { pytest: tally(pytest), vitest: tally(vitest), playwright: tally(playwright) }

  const all = Object.entries({ pytest, vitest, playwright }).flatMap(([suite, cases]) =>
    (cases ?? []).map((c) => ({ ...c, suite })),
  )
  const failures = all.filter((c) => c.status === 'failed')
  const slowest = [...(playwright ?? [])]
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, 10)
    .map((c) => ({ name: c.name, seconds: Math.round(c.seconds * 10) / 10 }))
  const timings = timingsOf(pytest ?? [], playwright ?? [])
  const trace = readTrace(dir, steps)

  const stepsFailed = steps.filter((s) => s.status === 'failed')
  const notRun = planned - steps.length // the steps after the one that failed never ran
  const passed = stepsFailed.length === 0 && failures.length === 0
  const summary = { ...meta, passed, steps, suites, trace, failures, slowest, timings }
  writeFileSync(join(dir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n')
  writeFileSync(join(dir, 'summary.md'), markdownOf(summary, notRun))
  writeFileSync(join(dir, 'index.html'), htmlOf(dir, summary))
  return summary
}
