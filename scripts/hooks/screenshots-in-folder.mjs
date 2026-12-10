// Claude Code PreToolUse hook for the ui-check subagent (.claude/agents/ui-check.md): any Playwright
// MCP call that writes a file (a screenshot, or a snapshot, console or network log saved with a
// filename) must write it inside .playwright-mcp/, which git ignores. Without a filename the server
// already saves there; with one it resolves the name against the project root, so `page.png` would
// land in the repo and be committed by the next `git add .`.
import { readFileSync } from 'node:fs'
import { isAbsolute, relative, resolve } from 'node:path'

const input = JSON.parse(readFileSync(0, 'utf8') || '{}')
const filename = input.tool_input?.filename
const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd()
const folder = resolve(root, '.playwright-mcp')

function insideFolder(name) {
  const rel = relative(folder, resolve(root, String(name)))
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

if (filename !== undefined && filename !== null && filename !== '' && !insideFolder(filename)) {
  console.error(
    `Files from ui-check go in .playwright-mcp/, which git ignores. Use a filename such as .playwright-mcp/dashboard-light.png, or leave filename out. Refused: ${filename}`,
  )
  process.exit(2) // blocks the tool call and shows this message to the agent
}
