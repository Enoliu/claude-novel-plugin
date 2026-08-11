# Claude Novel Plugin（claude-novel）

Claude Code 小说创作插件：从故事概念到成稿的完整工作流。  
移植自 [opencode-novel-plugin](https://github.com/wmzy/opencode-novel-plugin)，功能对齐并适配 Claude Code。

| | |
|--|--|
| 版本 | 1.0.0 |
| 许可 | AGPL-3.0-or-later |
| 数据 | 项目根目录 `.novel/` |
| 工具 | MCP `novel` → 会话内 `mcp__novel__novel_*` |

---

## 文档（请从这里读）

| 文档 | 适合谁 | 内容 |
|------|--------|------|
| **[docs/USER.md](./docs/USER.md)** | 作者 / 使用者 | 安装、命令、工作流、写章、伏笔、FAQ |
| **[docs/DEVELOPER.md](./docs/DEVELOPER.md)** | 开发 / 维护 | 架构、MCP 契约、完成度逻辑、构建发布、排障 |

---

## 一分钟安装

```bash
cd claude-novel-plugin/mcp && npm install && npm run build
claude plugin marketplace add /absolute/path/to/claude-novel-plugin
claude plugin install claude-novel@local-claude-novel -s user
```

开发调试：

```bash
claude --plugin-dir /absolute/path/to/claude-novel-plugin
```

在**小说项目根目录**启动 Claude Code。

---

## 一分钟开写

```
/claude-novel:novel-init
/claude-novel:novel-concept
… → /claude-novel:write-chapter 1
/claude-novel:novel-status
```

智能入口（只建议下一步）：`/claude-novel:novel`

完整命令表与说明 → [用户手册](./docs/USER.md)。

---

## 功能一览

| 类别 | 内容 |
|------|------|
| MCP ×6 | init / status / save_chapter / context / guide / update |
| Agents ×3 | planner · writer · editor |
| Commands ×11 | `/claude-novel:*` |
| Skills ×5 | workflow · writing · editor · wuxia · reality |
| 提示词 ×15 | RTCO（含武侠 + 现实映射） |

```
概念 → 世界观 → 角色 → 大纲 → 场景 → 正文(循环) → 审稿
```

---

## 仓库结构（简）

```
claude-novel-plugin/
├── agents/ commands/ skills/   # Claude Code 插件面
├── mcp/src → mcp/dist          # MCP 工具实现（须 build）
├── docs/USER.md                # 用户手册
├── docs/DEVELOPER.md           # 开发者文档
└── LICENSE                     # AGPL-3.0-or-later
```

---

## 与 OpenCode 原版

工具经 MCP 暴露（名称带前缀）；无 agent temperature / 主 agent 选择器；选择题用 AskUserQuestion。  
完成度启发式、拆分大纲路径、伏笔 upsert 等为本端口增强，详见 [开发者文档 §12–13](./docs/DEVELOPER.md)。

---

## 许可与致谢

AGPL-3.0-or-later。移植自 opencode-novel-plugin，并融合 novel-workflow-mcp、AI_NovelGenerator、MuMuAINovel 等思想。分发时请提供源码并保留署名。
