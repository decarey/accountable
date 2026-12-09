# Brand guide as a Claude skill

I moved `docs/BRAND.md` into a Claude Code skill at `.claude/skills/brand/SKILL.md`. The skill's description tells Claude to load it for any UI work, so the brand rules come in when they are needed instead of sitting in `AGENTS.md` for every task. The skill is in `skills/brand/SKILL.md` here.

Alongside it I added the Playwright MCP server so Claude can open the app and check the UI against the brand. The project's `.mcp.json`:

```json
{
  "mcpServers": {
    "playwright": {
      "type": "stdio",
      "command": "npx",
      "args": ["@playwright/mcp@latest"]
    }
  }
}
```

My build is at https://github.com/jawahargit/accountable.
