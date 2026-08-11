# Claude Novel Plugin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Port opencode-novel-plugin 1.1.1 to a full Claude Code plugin with identical novel-writing workflow features.

**Architecture:** Claude Code plugin (`claude-novel`) with (1) Node MCP stdio server exposing 6 tools, (2) 3 subagents, (3) 11 slash commands, (4) 5 skills. Data lives in project `.novel/`. MCP tools resolve project dir via `process.cwd()`.

**Tech Stack:** TypeScript, `@modelcontextprotocol/sdk`, zod, Claude Code plugin layout.

## Global Constraints

- Plugin name: `claude-novel`
- Location: `C:\Users\59592\.opencode\plugins\claude-novel-plugin`
- License: AGPL-3.0-or-later (upstream compatible), credit opencode-novel-plugin + novel-workflow-mcp / AI_NovelGenerator / MuMuAINovel
- Tool names: `novel_init`, `novel_status`, `novel_save_chapter`, `novel_context`, `novel_guide`, `novel_update`
- MCP server id: `novel` → tools appear as `mcp__novel__novel_*`
- No temperature control on agents (Claude Code limitation) — use model tiers instead
- Commands use AskUserQuestion (not OpenCode Question)
- Commands/skills/agents reference tools as `novel_init` etc. and note MCP prefix may apply

---

### Task 1: Scaffold

**Files:**
- Create: `.claude-plugin/plugin.json`, `.mcp.json`, `mcp/package.json`, `mcp/tsconfig.json`, `README.md`

### Task 2: Core lib port

**Files:**
- Create: `mcp/src/lib/utils.ts`, `templates.ts`, `prompts.ts`

Port from opencode-novel-plugin `src/utils.ts`, `templates.ts`, `prompts.ts` with projectDir = cwd.

### Task 3: MCP tools + server

**Files:**
- Create: `mcp/src/tools/{init,status,save,context,guide,track}.ts`, `mcp/src/server.ts`

### Task 4: Agents / commands / skills

**Files:**
- Create: `agents/*.md`, `commands/*.md`, `skills/*/SKILL.md`

### Task 5: Build + smoke test

- `npm install && npm run build` in mcp/
- Run tool smoke tests via node
- `claude plugin validate` if available
