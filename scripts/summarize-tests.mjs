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

/** The tests in Playwright's JSON report, with the notes a test attached to itself. */
function readPlaywright(file) {
  if (!existsSync(file)) return null
  const report = JSON.parse(readFileSync(file, 'utf8'))
  const cases = []
  const walk = (suite, trail) => {
    const here = suite.title && !suite.file ? [...trail, suite.title] : trail
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        const last = test.results?.[test.results.length - 1]
        const status =
          test.status === 'skipped'
            ? 'skipped'
            : test.status === 'unexpected'
              ? 'failed'
              : test.status === 'flaky'
                ? 'flaky'
                : 'passed'
        cases.push({
          name: [...here, spec.title].join(' › '),
          file: spec.file,
          seconds: (last?.duration ?? 0) / 1000,
          status,
          message: last?.error?.message
            ?.replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g'), '')
            .slice(0, 400),
          notes: (test.annotations ?? [])
            .filter((n) => n.type === 'timing')
            .map((n) => n.description),
        })
      }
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

export function summarize({ dir, steps, planned, meta }) {
  const pytest = readJunit(join(dir, 'pytest.xml'))
  const vitest = readJunit(join(dir, 'vitest.xml'))
  const playwright = readPlaywright(join(dir, 'playwright.json'))
  const suites = { pytest: tally(pytest), vitest: tally(vitest), playwright: tally(playwright) }

  const all = [
    ...(pytest ?? []).map((c) => ({ ...c, suite: 'pytest' })),
    ...(vitest ?? []).map((c) => ({ ...c, suite: 'vitest' })),
    ...(playwright ?? []).map((c) => ({ ...c, suite: 'playwright' })),
  ]
  const failures = all.filter((c) => c.status === 'failed')
  const slowest = [...(playwright ?? [])]
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, 10)
    .map((c) => ({ name: c.name, seconds: Math.round(c.seconds * 10) / 10 }))
  // Speed figures the tests measured and attached (QB1 in pytest, QB2 in Playwright).
  const timings = [
    ...(pytest ?? [])
      .filter((c) => c.properties.timing_ms)
      .map((c) => ({ test: c.name, ms: Number(c.properties.timing_ms), budgetMs: 100 })),
    ...(playwright ?? []).flatMap((c) => c.notes.map((note) => ({ test: c.name, note }))),
  ]

  const traceLog = steps.find((s) => s.title.startsWith('Spec traceability'))
  let trace = null
  if (traceLog?.log && existsSync(join(dir, 'logs', traceLog.log))) {
    trace = readFileSync(join(dir, 'logs', traceLog.log), 'utf8').match(/Spec IDs:.*/)?.[0] ?? null
  }

  const stepsFailed = steps.filter((s) => s.status === 'failed')
  const notRun = planned - steps.length // the steps after the one that failed never ran
  const passed = stepsFailed.length === 0 && failures.length === 0
  const summary = { ...meta, passed, steps, suites, trace, failures, slowest, timings }
  writeFileSync(join(dir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n')

  const row = (name, t) =>
    t
      ? `| ${name} | ${t.total} | ${t.passed} | ${t.failed} | ${t.skipped + t.flaky} | ${t.seconds} s |`
      : `| ${name} | not run | | | | |`
  const md = [
    `# Test run ${passed ? 'passed' : 'FAILED'}`,
    '',
    `- Commit: \`${meta.commit}\` on \`${meta.branch}\`${meta.uncommittedChanges ? ' (with uncommitted changes)' : ''}`,
    `- Started: ${meta.startedAt}`,
    `- ${meta.platform}, Node ${meta.node}`,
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
    failures.length ? '## Failures\n' : null,
    ...failures.map(
      (f) => `- **${f.suite}**: ${f.name}${f.message ? `\n  \`${f.message.split('\n')[0]}\`` : ''}`,
    ),
    failures.length ? '' : null,
    timings.length ? '## Speed figures measured by the tests\n' : null,
    ...timings.map((t) =>
      t.note ? `- ${t.note}` : `- ${t.test}: ${t.ms} ms (budget ${t.budgetMs} ms)`,
    ),
    timings.length ? '' : null,
    slowest.length ? '## Slowest Playwright tests\n' : null,
    ...slowest.map((s) => `- ${s.seconds} s: ${s.name}`),
    '',
  ]
    .filter((line) => line !== null)
    .join('\n')
  writeFileSync(join(dir, 'summary.md'), md)

  const link = (path, text) => (existsSync(join(dir, path)) ? `<a href="${path}">${text}</a>` : '')
  const html = `<!doctype html><meta charset="utf-8"><title>Test run ${escape(meta.commit)}</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:60rem;margin:2rem auto;padding:0 1rem;color:#073b4c}
table{border-collapse:collapse;width:100%;margin:.5rem 0 1.5rem}td,th{text-align:left;padding:.35rem .6rem;border-bottom:1px solid #cdd8db}
.ok{color:#037c5d}.bad{color:#c43a5b}code{background:#f0f4f5;padding:.1rem .3rem;border-radius:4px}</style>
<h1 class="${passed ? 'ok' : 'bad'}">Test run ${passed ? 'passed' : 'FAILED'}</h1>
<p>Commit <code>${escape(meta.commit)}</code> on <code>${escape(meta.branch)}</code>${meta.uncommittedChanges ? ' (uncommitted changes)' : ''}, ${escape(meta.startedAt)}.${trace ? ` ${escape(trace)}` : ''}</p>
<p>${[link('playwright-html/index.html', 'Playwright report'), link('screens', 'Screenshots'), link('playwright-artifacts', 'Traces and per-test screenshots'), link('summary.md', 'summary.md'), link('summary.json', 'summary.json'), link('logs', 'Step logs')].filter(Boolean).join(' · ')}</p>
<h2>Tests</h2><table><tr><th>Suite<th>Tests<th>Passed<th>Failed<th>Skipped or flaky<th>Time</tr>
${Object.entries(suites)
  .map(
    ([name, t]) =>
      `<tr><td>${name}${t ? `<td>${t.total}<td>${t.passed}<td class="${t.failed ? 'bad' : ''}">${t.failed}<td>${t.skipped + t.flaky}<td>${t.seconds} s` : '<td colspan="5">not run'}</tr>`,
  )
  .join('\n')}</table>
<h2>Steps</h2><table><tr><th>Step<th>Result<th>Time<th>Output</tr>
${steps.map((s) => `<tr><td>${escape(s.title)}<td class="${s.status === 'passed' ? 'ok' : 'bad'}">${s.status}<td>${s.seconds} s<td><a href="logs/${escape(s.log)}">log</a></tr>`).join('\n')}</table>
${failures.length ? `<h2>Failures</h2><ul>${failures.map((f) => `<li><b>${f.suite}</b>: ${escape(f.name)}<br><code>${escape((f.message ?? '').split('\n')[0])}</code>`).join('')}</ul>` : ''}
${timings.length ? `<h2>Speed figures measured by the tests</h2><ul>${timings.map((t) => `<li>${escape(t.note ?? `${t.test}: ${t.ms} ms (budget ${t.budgetMs} ms)`)}`).join('')}</ul>` : ''}
${slowest.length ? `<h2>Slowest Playwright tests</h2><ol>${slowest.map((s) => `<li>${s.seconds} s: ${escape(s.name)}`).join('')}</ol>` : ''}
`
  writeFileSync(join(dir, 'index.html'), html)
  return summary
}
