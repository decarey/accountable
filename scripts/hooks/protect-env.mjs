// Claude Code PreToolUse hook (.claude/settings.json): refuse any change to .env, or to .env.*
// other than .env.example, whether through the file tools or a shell command. Your own keys live
// there, and only you edit them.
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'

const input = JSON.parse(readFileSync(0, 'utf8') || '{}')
const tool = input.tool_input ?? {}

const isEnv = (name) => /^\.env(\..+)?$/.test(name) && name !== '.env.example'

function touchesEnv() {
  if (input.tool_name === 'Bash') {
    // Any mention of a .env file as a word: `> .env`, `sed -i .env`, `cp x .env.local`, `rm ./.env`.
    const words = String(tool.command ?? '').match(/[^\s'"`;|&<>()=]+/g) ?? []
    return words.some((word) => isEnv(basename(word)))
  }
  const path = tool.file_path ?? tool.notebook_path ?? tool.path ?? ''
  return isEnv(basename(String(path)))
}

if (touchesEnv()) {
  console.error(
    '.env is protected: only the person edits it. Ask them to make the change, or use .env.example for a shared template.',
  )
  process.exit(2) // blocks the tool call and shows this message to the agent
}
