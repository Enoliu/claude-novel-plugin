# Claude Novel 开发者文档

面向移植、二次开发、排障与发布。用户向说明见 [USER.md](./USER.md)。

| 项目 | 说明 |
|------|------|
| 插件名 | `claude-novel` |
| 版本 | 1.0.0 |
| 许可 | AGPL-3.0-or-later |
| 上游 | opencode-novel-plugin |
| 运行时 | Claude Code 插件 + Node MCP（stdio） |

---

## 1. 架构

```
Claude Code 会话
  ├── agents/*.md          → 子代理 / 人格与工具白名单
  ├── commands/*.md        → 斜杠命令（/claude-novel:*）
  ├── skills/*/SKILL.md    → 可加载创作规范
  └── MCP server "novel"   → node ${CLAUDE_PLUGIN_ROOT}/mcp/dist/server.js
        ├── novel_init
        ├── novel_status
        ├── novel_save_chapter
        ├── novel_context
        ├── novel_guide
        └── novel_update
```

小说项目数据：**会话 cwd 下的 `.novel/`**（`createContext()` → `process.cwd()`）。

```
用户项目/
└── .novel/          ← 工具读写目标
claude-novel-plugin/ ← 本仓库（插件源码）
```

---

## 2. 目录结构

```
claude-novel-plugin/
├── .claude-plugin/
│   ├── plugin.json          # name/version/license
│   └── marketplace.json     # local-claude-novel 源
├── .mcp.json                # MCP 启动命令
├── agents/
│   ├── novel-planner.md
│   ├── novel-writer.md
│   └── novel-editor.md
├── commands/                # 11 个命令 md
├── skills/
│   ├── novel-workflow/
│   ├── novel-writing/
│   ├── novel-editor/
│   ├── novel-wuxia/
│   └── novel-reality/
├── mcp/
│   ├── package.json         # @modelcontextprotocol/sdk, zod
│   ├── tsconfig.json        # ESM, outDir dist
│   ├── src/
│   │   ├── server.ts        # ListTools + CallTool
│   │   ├── lib/
│   │   │   ├── context.ts   # ToolContext, getProjectDir
│   │   │   ├── utils.ts     # 路径、完成度、阶段、伏笔分层
│   │   │   ├── templates.ts # init 文档模板
│   │   │   └── prompts.ts   # 15 RTCO 模板
│   │   └── tools/
│   │       ├── init.ts
│   │       ├── status.ts
│   │       ├── save.ts
│   │       ├── context.ts
│   │       ├── guide.ts
│   │       └── track.ts     # novel_update
│   └── dist/                # 运行所需（须提交或发布前 build）
├── docs/
│   ├── USER.md
│   ├── DEVELOPER.md
│   └── superpowers/plans/   # 实现计划存档
├── LICENSE
└── README.md                # 入口索引
```

---

## 3. 构建

```bash
cd mcp
npm install
npm run build      # tsc → dist/
```

运行入口：`mcp/dist/server.js`（shebang + ESM）。

`.mcp.json`：

```json
{
  "mcpServers": {
    "novel": {
      "command": "node",
      "args": ["${CLAUDE_PLUGIN_ROOT}/mcp/dist/server.js"]
    }
  }
}
```

`CLAUDE_PLUGIN_ROOT` 由 Claude Code 在加载插件时注入。

---

## 4. 安装与开发循环

### 用户级安装（marketplace）

```bash
claude plugin marketplace add /absolute/path/to/claude-novel-plugin
claude plugin install claude-novel@local-claude-novel -s user
```

缓存目录示例：

```text
~/.claude/plugins/cache/local-claude-novel/claude-novel/1.0.0/
```

**源码修改不会自动同步到 cache。** 发布变更：

```bash
cd mcp && npm run build
claude plugin uninstall claude-novel@local-claude-novel -s user
claude plugin install claude-novel@local-claude-novel -s user
```

或升 `version` 后再 install。

### 开发加载（推荐改代码时用）

```bash
claude --plugin-dir /absolute/path/to/claude-novel-plugin
```

会话内 `/reload-plugins`。确保 `mcp/dist` 已是最新 build。

### 校验

```bash
claude plugin validate /path/to/claude-novel-plugin
claude plugin details claude-novel@local-claude-novel
```

---

## 5. MCP 工具契约

会话内名称：`mcp__novel__novel_<short>`。  
实现：`mcp/src/tools/*.ts` 导出 `novelXxxExecute(args, ctx)`，返回 **string**（markdown 报告）；`server.ts` 包成 MCP `text` content。

### 5.1 `novel_init`

| 字段 | 类型 | 必填 | 默认 |
|------|------|------|------|
| title | string | ✓ | |
| genre | string | ✓ | |
| targetWords | number | | 200000 |
| chapterCount | number | | 50 |
| theme | string | | |
| narrativePerspective | string | | 第三人称有限 |

- 若 `.novel/` 已存在 → 错误返回，不覆盖  
- 武侠：`genre` 含「武」/「功夫」或 `=== "武侠"` → 写 wuxia 三文件  

### 5.2 `novel_status`

| 字段 | 类型 | 默认 |
|------|------|------|
| detailed | boolean | false |

阶段与 ✅/⬜ 使用 **实质完成度**（见 §6），不是 `existsSync`。

### 5.3 `novel_save_chapter`

| 字段 | 类型 | 必填 |
|------|------|------|
| chapterNumber | number | ✓ |
| title | string | ✓ |
| content | string | ✓ |
| updateState | boolean | 默认 true（仅提示 update） |

写入：`.novel/chapters/chapter-${pad3}.md`，首行 `# 第N章 ${title}`。

### 5.4 `novel_context`

| 字段 | 类型 | 默认 |
|------|------|------|
| chapterNumber | number | 必填 |
| sceneId | string | 未用 |
| includePrompts | boolean | true |

读取优先级见 §7。

### 5.5 `novel_guide`

| section | 内容 |
|---------|------|
| workflow / prompts / writing / foreshadow / characters | 内置长文本常量 |

### 5.6 `novel_update`

| action | content | chapterNumber |
|--------|---------|---------------|
| character-state | JSON `{ updates: [...] }` | 写入 lastUpdatedChapter |
| summary | 正文或含 `## 第N章` | 按章 upsert |
| foreshadow | JSON `{ items: [...] }` | id upsert |
| prompt | 模板名字符串 | 填充 {chapterNumber} 等 |

---

## 6. 完成度与阶段（utils.ts）

### 启发式

```ts
isTemplateLike(content)  // 请填写 / 模板方括号 / 实质汉字过少
isContentFilled(content) // 非空且非 template-like
```

### 分阶段完成

| 检查 | 逻辑 |
|------|------|
| isDocFilled(docType) | 单文件 content filled |
| isCharactersFilled | profiles filled **或** characters/*.md（非 profiles）任一 filled |
| isOutlineDetailedFilled | outline-detailed **或** outline/ 下任一 filled |
| isScenesFilled | scenes.md **或** scenes/ 下任一 filled |

### `determinePhase`（async）

返回「当前应推进的阶段」：

```
!concept → concept
concept && !world → world-building
chars && world && !outlineDetailed path… → outline / scenes
scenes && writtenChapters>0 → writing
```

`status.ts` 与命令文案依赖此逻辑；改启发式时两边一起测。

---

## 7. 路径与拆分读取

| 辅助函数 | 路径 |
|----------|------|
| getDocPath(dir, type) | 标准单文件 |
| getOutlineChapterPath(dir, n) | `.novel/outline/chapter-NNN.md` |
| getScenesChapterPath(dir, n) | `.novel/scenes/chapter-NNN.md` |
| getCharacterProfilePath(dir, name) | `.novel/characters/${name}.md` |
| readChapterOutline | 拆分优先 → outline-detailed 截 `## 第N章` |
| readChapterScenes | 拆分优先 → scenes.md |
| extractChapterSection | 从整本大纲截章 |
| padChapter | `1` → `"001"` |

`novel_context` 角色：从大纲 + state + profiles 标题收集名字 → 优先单人档案 → 再 profiles 切片；上限约 8 人。

武侠/现实块：仅 `isContentFilled` 后注入。

---

## 8. 伏笔分层 `partitionForeshadow`

| 桶 | 条件 |
|----|------|
| mustResolve | targetChapter === 当前 且 pending/planted |
| upcoming | 当前 < target ≤ 当前+3 |
| planted | status===planted 且 target 空或不过远 |
| 丢弃 | resolved / abandoned / 远期 pending |

`updateForeshadow`：按 id 查找，有则 `Object.assign`，无则 push（**允许 planted 新建**）。

---

## 9. 摘要 upsert

`updateSummary`：

1. 有 `chapterNumber` 且 content 无 `## 第N章` → 包成一节写入  
2. content 含多节 `## 第N章` → 逐节 merge  
3. 否则整文件覆盖  

`compactSummary`（context 用）：保留前言 + 最近 K 章，控制 token。

---

## 10. Agents / Commands / Skills 约定

### Agent frontmatter

```yaml
name: novel-writer
description: ...
model: sonnet
tools: Read, Glob, Grep, Bash, Write, Edit, AskUserQuestion, mcp__novel__novel_context, ...
```

- 无 `temperature`（Claude Code 限制）  
- 工具名必须写 MCP 全名才进白名单  

### Command

```yaml
---
description: ...
argument-hint: "<章节编号>"   # 可选
---
```

- 正文斜杠引用统一 `/claude-novel:…`  
- 交互用 `AskUserQuestion`，不要写 OpenCode `Question`  
- `$ARGUMENTS` 接用户参数  

### Skill

`skills/<id>/SKILL.md` + YAML `name` / `description`。

---

## 11. 提示词（prompts.ts）

15 个导出常量 + `getPromptTemplate(name)` + `fillPrompt(template, vars)`。

| name | 常量 |
|------|------|
| concept | CONCEPT_PROMPT |
| world-building | WORLD_BUILDING_PROMPT |
| characters | CHARACTER_PROFILES_PROMPT |
| outline-brief / outline-detailed | … |
| scenes | SCENES_PROMPT |
| chapter-write / chapter-continue | … |
| consistency-check | … |
| character-state-update / summary-update | … |
| wuxia-martial-arts / wuxia-combat | … |
| reality-source / character-archetype | … |

模板变量为 `{camelCase}` 占位，由 `fillPrompt` 替换。

---

## 12. 与 OpenCode 上游映射

| 上游 | 本端口 |
|------|--------|
| `tool()` 注册 | MCP `server.ts` |
| agents/*.ts 工厂 | agents/*.md |
| commands 同名 | 去 agent frontmatter，加 MCP 说明 |
| Question | AskUserQuestion |
| `getDocPath` 误用文件名（status） | `join(novelDir, file)` + 完成度 API |
| foreshadow 仅 update 已有 | upsert |
| 工作目录 | 原版 plugin directory API → `process.cwd()` |

非目标：primary agent 选择器、temperature、无 MCP 前缀的短工具名。

---

## 13. 本端口增强清单（回归时对照）

- [x] 完成度启发式，init 后阶段为 concept、全 ⬜  
- [x] determinePhase async + 与 status 一致  
- [x] outline/scenes/character 拆分路径  
- [x] foreshadow id upsert + context 分层  
- [x] character-state.lastUpdatedChapter  
- [x] summary 按章 upsert  
- [x] 未填武侠/现实模板不进 context  
- [x] 命令命名空间 `/claude-novel:`  

---

## 14. 手工冒烟（无测试框架时）

```bash
cd mcp && npm run build
TMP=$(mktemp -d) && cd "$TMP"
# Node ESM 直接 import dist 中 *Execute（Windows 用 file:///C:/... 绝对 URL）
```

建议断言：

1. init 后 status：阶段概念、全部 ⬜  
2. 写入足够长的 concept.md → 阶段 world-building、概念 ✅  
3. 仅写 `outline/chapter-001.md` → context(1) 含该内容  
4. foreshadow：planted 新 id 总计+1；context 含「本章必须」不含远期 pending  
5. summary 两次不同 chapterNumber → 文件中两节并存  
6. character-state + chapterNumber → state.json 有 lastUpdatedChapter  

---

## 15. 故障排查

| 现象 | 排查 |
|------|------|
| ERR_UNSUPPORTED_ESM_URL_SCHEME | 勿用 `C:\` 字符串当 import；用 `pathToFileURL` 或相对 ESM |
| 工具写错盘 | 查 Claude 启动 cwd；错误信息应含 novelDir |
| cache 仍是旧逻辑 | uninstall + install；`rg isTemplateLike cache/.../dist` |
| plugin details 数字奇怪 | skills+commands 可能被合计；以目录文件数为准 |
| AGPL 分发 | 附 LICENSE 与源码获取方式；cache 含 node_modules 时注意合规 |

---

## 16. 发布检查单

1. `mcp` 下 `npm run build` 无错误  
2. `claude plugin validate .`  
3. 冒烟 §14  
4. `docs/USER.md` / `DEVELOPER.md` / 根 `README.md` 版本号一致  
5. `plugin.json` 与 `marketplace.json` 的 version 对齐  
6. 不把密钥写进 templates/prompts  
7. LICENSE 与上游致谢保留  

---

## 17. 有意未做 / 后续可做

| 项 | 说明 |
|----|------|
| 单元测试包 | 优先测 utils 完成度与 partitionForeshadow |
| NOVEL_PROJECT_DIR | 覆盖 cwd，多根工作区 |
| editor 更低温度模型 | 按账号模型列表调 frontmatter |
| prompt action 改名 get_prompt | 破坏性，需改 agents |
| 公开发布 npm/marketplace | 需独立托管与 AGPL 源码入口 |

---

## 18. 关键文件速查

| 改什么 | 文件 |
|--------|------|
| 完成度/阶段/伏笔分层 | `mcp/src/lib/utils.ts` |
| 状态报告 | `mcp/src/tools/status.ts` |
| 写作上下文 | `mcp/src/tools/context.ts` |
| 状态/摘要/伏笔写入 | `mcp/src/tools/track.ts` |
| 初始化模板 | `mcp/src/lib/templates.ts` + `init.ts` |
| RTCO 文案 | `mcp/src/lib/prompts.ts` |
| 工具 schema | `mcp/src/server.ts` |
| 命令文案 | `commands/*.md` |
| Agent 人设/白名单 | `agents/*.md` |

---

**用户入口：** [USER.md](./USER.md)  
**仓库入口：** [../README.md](../README.md)
