#!/usr/bin/env node
/**
 * Claude Novel MCP server — stdio transport.
 * Tools: novel_init, novel_status, novel_save_chapter, novel_context, novel_guide, novel_update
 */
import { Server } from "@modelcontextprotocol/sdk/server/index.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
  type CallToolResult,
} from "@modelcontextprotocol/sdk/types.js"
import { createContext } from "./lib/context.js"
import { novelInitExecute } from "./tools/init.js"
import { novelStatusExecute } from "./tools/status.js"
import { novelSaveChapterExecute } from "./tools/save.js"
import { novelContextExecute } from "./tools/context.js"
import { novelGuideExecute } from "./tools/guide.js"
import { novelUpdateExecute } from "./tools/track.js"

function textResult(text: string, isError = false): CallToolResult {
  return {
    content: [{ type: "text", text }],
    isError,
  }
}

const tools = [
  {
    name: "novel_init",
    description:
      "初始化一个新的小说创作项目。创建 .novel 目录和所有必要的模板文件（故事概念、世界观、角色档案等）。使用场景：用户想要开始一部新小说的创作时。",
    inputSchema: {
      type: "object" as const,
      properties: {
        title: { type: "string", description: "小说标题" },
        genre: { type: "string", description: "类型（如：玄幻、都市、科幻、悬疑等）" },
        targetWords: { type: "number", description: "目标总字数，默认200000" },
        chapterCount: { type: "number", description: "预计章节数，默认50" },
        theme: { type: "string", description: "核心主题（如：成长、复仇、救赎等）" },
        narrativePerspective: { type: "string", description: "叙事视角，默认第三人称有限" },
      },
      required: ["title", "genre"],
    },
  },
  {
    name: "novel_status",
    description:
      "获取当前小说项目的状态报告。包括：当前工作流阶段、各文档完成情况、场景/章节进度、字数统计、伏笔追踪状态。",
    inputSchema: {
      type: "object" as const,
      properties: {
        detailed: { type: "boolean", description: "是否显示详细信息" },
      },
    },
  },
  {
    name: "novel_save_chapter",
    description:
      "保存一个完成的章节到 chapters 目录，自动编号和统计字数。使用场景：完成一章的写作后保存。",
    inputSchema: {
      type: "object" as const,
      properties: {
        chapterNumber: { type: "number", description: "章节编号（从1开始）" },
        title: { type: "string", description: "章节标题" },
        content: { type: "string", description: "章节正文内容" },
        updateState: { type: "boolean", description: "是否同时提示更新角色状态和摘要，默认true" },
      },
      required: ["chapterNumber", "title", "content"],
    },
  },
  {
    name: "novel_context",
    description:
      "为写作指定章节构建完整的上下文信息。包括：本章大纲、角色档案、角色当前状态、前文摘要、上一章末尾、伏笔提醒、写作提示词模板。优先级分层：P0(大纲) > P1(角色/衔接) > P2(伏笔/摘要)。",
    inputSchema: {
      type: "object" as const,
      properties: {
        chapterNumber: { type: "number", description: "要写作的章节编号" },
        sceneId: { type: "string", description: "场景ID（如 1.1, 2.3）" },
        includePrompts: { type: "boolean", description: "是否包含提示词模板，默认true" },
      },
      required: ["chapterNumber"],
    },
  },
  {
    name: "novel_guide",
    description:
      "获取小说创作工作流指南。可选 section: workflow, prompts, writing, foreshadow, characters。",
    inputSchema: {
      type: "object" as const,
      properties: {
        section: {
          type: "string",
          enum: ["workflow", "prompts", "writing", "foreshadow", "characters"],
          description: "要查看的指南部分，默认显示完整工作流",
        },
      },
    },
  },
  {
    name: "novel_update",
    description:
      "更新小说项目的追踪数据。支持：角色状态(character-state)、前文摘要(summary)、伏笔(foreshadow)、获取提示词(prompt)。",
    inputSchema: {
      type: "object" as const,
      properties: {
        action: {
          type: "string",
          enum: ["character-state", "summary", "foreshadow", "prompt"],
          description: "更新类型",
        },
        content: { type: "string", description: "更新内容（JSON字符串或Markdown文本）" },
        chapterNumber: { type: "number", description: "相关章节编号" },
      },
      required: ["action", "content"],
    },
  },
]

const server = new Server(
  { name: "claude-novel", version: "1.0.0" },
  {
    capabilities: { tools: {} },
    instructions:
      "Novel writing tools for the claude-novel plugin. Use novel_init to start a project, novel_status to check progress, novel_context before writing, novel_save_chapter after writing, novel_update to track state, novel_guide for workflow help. Project data lives in .novel/ under the current working directory.",
  },
)

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }))

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params
  const ctx = createContext()
  const a = (args ?? {}) as Record<string, unknown>

  try {
    switch (name) {
      case "novel_init":
        return textResult(
          await novelInitExecute(
            {
              title: String(a.title ?? ""),
              genre: String(a.genre ?? ""),
              targetWords: a.targetWords != null ? Number(a.targetWords) : undefined,
              chapterCount: a.chapterCount != null ? Number(a.chapterCount) : undefined,
              theme: a.theme != null ? String(a.theme) : undefined,
              narrativePerspective:
                a.narrativePerspective != null ? String(a.narrativePerspective) : undefined,
            },
            ctx,
          ),
        )
      case "novel_status":
        return textResult(
          await novelStatusExecute(
            { detailed: a.detailed != null ? Boolean(a.detailed) : undefined },
            ctx,
          ),
        )
      case "novel_save_chapter":
        return textResult(
          await novelSaveChapterExecute(
            {
              chapterNumber: Number(a.chapterNumber),
              title: String(a.title ?? ""),
              content: String(a.content ?? ""),
              updateState: a.updateState != null ? Boolean(a.updateState) : undefined,
            },
            ctx,
          ),
        )
      case "novel_context":
        return textResult(
          await novelContextExecute(
            {
              chapterNumber: Number(a.chapterNumber),
              sceneId: a.sceneId != null ? String(a.sceneId) : undefined,
              includePrompts: a.includePrompts != null ? Boolean(a.includePrompts) : undefined,
            },
            ctx,
          ),
        )
      case "novel_guide":
        return textResult(
          await novelGuideExecute(
            {
              section: a.section as
                | "workflow"
                | "prompts"
                | "writing"
                | "foreshadow"
                | "characters"
                | undefined,
            },
            ctx,
          ),
        )
      case "novel_update":
        return textResult(
          await novelUpdateExecute(
            {
              action: a.action as "character-state" | "summary" | "foreshadow" | "prompt",
              content: String(a.content ?? ""),
              chapterNumber: a.chapterNumber != null ? Number(a.chapterNumber) : undefined,
            },
            ctx,
          ),
        )
      default:
        return textResult(`Unknown tool: ${name}`, true)
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return textResult(`Tool error: ${msg}`, true)
  }
})

async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
