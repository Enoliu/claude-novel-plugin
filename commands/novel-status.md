---
description: 查看小说项目的当前状态和进度
---

> **工具说明**：请调用 MCP 工具 `mcp__novel__novel_*`（短名：novel_init / novel_status / novel_context / novel_save_chapter / novel_update / novel_guide）。交互式选择题用 AskUserQuestion。文档用 Read + Edit/Write 写入 `.novel/`。


<command-instruction>

查看小说项目的完整状态报告。

## 执行步骤

1. 调用 `mcp__novel__novel_status(detailed: true)` 获取详细状态
2. 将结果展示给用户
3. 根据当前阶段给出下一步建议

## 建议逻辑

| 当前阶段 | 建议 |
|---------|------|
| concept | "故事概念尚未完成。使用 `/claude-novel:novel-concept` 继续设计。" |
| world-building | "世界观尚未完成。使用 `/claude-novel:novel-world` 继续构建。" |
| characters | "角色设计尚未完成。使用 `/claude-novel:novel-characters` 继续设计。" |
| outline | "大纲尚未完成。使用 `/claude-novel:novel-outline` 继续编写。" |
| scenes | "场景尚未完成。使用 `/claude-novel:novel-scenes` 继续设计。" |
| writing | "正在写作中。使用 `/claude-novel:write-chapter {N}` 继续写下一章。" |
| completed | "恭喜！小说已完成。使用 `/claude-novel:novel-review` 进行终审。" |

## 语言

使用中文回复。

</command-instruction>
