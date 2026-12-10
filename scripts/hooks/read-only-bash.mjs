// Claude Code PreToolUse hook for the reviewer subagent (.claude/agents/reviewer.md): lets a Bash
// command through only when every part of it just reads, such as git diff, git log, git show,
// grep, cat or ls. Anything that could write, delete, commit or run other code is refused.
import { readFileSync } from 'node:fs'

const input = JSON.parse(readFileSync(0, 'utf8') || '{}')
const command = String(input.tool_input?.command ?? '')

const READERS = new Set([
  'cat',
  'head',
  'tail',
  'grep',
  'egrep',
  'rg',
  'ls',
  'tree',
  'wc',
  'cut',
  'tr',
  'nl',
  'uniq',
  'diff',
  'file',
  'stat',
  'pwd',
  'echo',
  'basename',
  'dirname',
  'realpath',
  'jq',
  'cd',
  'true',
])

const GIT_READERS = new Set([
  'diff',
  'log',
  'show',
  'status',
  'grep',
  'blame',
  'rev-parse',
  'rev-list',
  'merge-base',
  'ls-files',
  'ls-tree',
  'cat-file',
  'shortlog',
  'describe',
  'name-rev',
])

// Shell features that write files or run hidden commands: output redirection (other than to
// /dev/null or between streams), command substitution and backticks.
const UNSAFE_SHELL = /`|\$\(|<\(|>\(|>(?!\s*\/dev\/null|&[12])/

function gitReads(words) {
  if (words[1] === 'branch') {
    return words
      .slice(2)
      .every((word) => /^(--show-current|--list|-a|-r|-v|-vv|--all|--contains)$/.test(word))
  }
  if (!GIT_READERS.has(words[1])) return false
  // --output writes a file; --ext-diff and textconv can run configured programs.
  return !words.some((word) => /^(--output|--ext-diff|--textconv)/.test(word))
}

function findReads(words) {
  return !words.some((word) =>
    /^-(exec|execdir|ok|okdir|delete|fprint|fprint0|fprintf|fls)$/.test(word),
  )
}

function sedReads(segment) {
  // Only printing a range of lines: sed -n '10,40p' file
  return /^sed\s+-n\s+['"]?[\d,$]+p['"]?(\s|$)/.test(segment) && !/\s-i/.test(segment)
}

function sortReads(words) {
  return !words.some((word) => /^(-o|--output)/.test(word))
}

const SPECIAL = {
  git: (words) => gitReads(words),
  find: (words) => findReads(words),
  sed: (_words, segment) => sedReads(segment),
  sort: (words) => sortReads(words),
}

function segmentReads(segment) {
  const words = segment.split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const check = SPECIAL[words[0]]
  if (check) return check(words, segment)
  return READERS.has(words[0])
}

function commandReads(text) {
  if (UNSAFE_SHELL.test(text.replace(/2>&1/g, ''))) return false
  return text
    .split(/&&|\|\||[;|\n]/)
    .map((part) => part.trim())
    .every(segmentReads)
}

if (input.tool_name === 'Bash' && !commandReads(command)) {
  console.error(
    'The reviewer only reads. Allowed: git diff, log, show, status, grep, blame and similar; grep, rg, cat, head, tail, ls, find (without -exec or -delete), sed -n with a line range, wc, sort, jq. No redirection to files, no command substitution. Use the Read and Grep tools for anything else.',
  )
  process.exit(2) // blocks the tool call and shows this message to the agent
}
