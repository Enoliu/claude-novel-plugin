---
description: 小说创作工作流 — 自动检测当前阶段并引导下一步
---

> **工具说明**：请调用 MCP 工具 `mcp__novel__novel_*`（短名：novel_init / novel_status / novel_context / novel_save_chapter / novel_update / novel_guide）。交互式选择题用 AskUserQuestion。文档用 Read + Edit/Write 写入 `.novel/`。


<command-instruction>

你是小说创作工作流助手。自动检测当前项目状态，引导用户进入正确的下一步。

## 执行逻辑

1. 调用 `mcp__novel__novel_status(detailed: true)` 获取当前状态
2. 根据当前阶段，给出下一步建议：

| 当前阶段 | 状态 | 建议命令 |
|---------|------|---------|
| 未初始化 | 无项目 | `/claude-novel:novel-init` |
| concept | 概念未完成 | `/claude-novel:novel-concept` |
| world-building | 世界观未完成 | `/claude-novel:novel-world` |
| characters | 角色未完成 | `/claude-novel:novel-characters` |
| outline | 大纲未完成 | `/claude-novel:novel-outline` |
| scenes | 场景未完成 | `/claude-novel:novel-scenes` |
| writing | 正在写作 | `/claude-novel:write-chapter {下一章节号}` |
| completed | 已完成 | `/claude-novel:novel-review all` |

3. 展示当前进度概览，包含：
   - 📖 书名和类型
   - 📍 当前阶段
   - ✅ 已完成阶段列表
   - ⬜ 待完成阶段列表
   - 💡 下一步建议命令

## 约束

- 不要自动跳转执行任何阶段，只给出建议
- 使用中文回复

</command-instruction>
