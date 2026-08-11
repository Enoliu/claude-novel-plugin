import { existsSync } from "node:fs"
import { join } from "node:path"
import {
  getNovelDir, getDocPath, getChaptersDir, getConfigPath,
  safeReadFile, safeReadJson, listMarkdownFiles,
  parseScenes, countWords, progressBar,
  determinePhase, isDocFilled,
  isOutlineDetailedFilled, isScenesFilled, isCharactersFilled,
} from "../lib/utils.js"
import type { NovelConfig, ForeshadowEntry } from "../lib/utils.js"
import type { ToolContext } from "../lib/context.js"

interface StatusArgs {
  detailed?: boolean
}

export async function novelStatusExecute(
  args: StatusArgs,
  ctx: ToolContext,
): Promise<string> {
  const dir = ctx.directory
  const novelDir = getNovelDir(dir)

  if (!existsSync(novelDir)) {
    return `❌ 未找到小说项目（查找目录: ${novelDir}）。请先使用 novel_init 初始化项目。`
  }

  const config = await safeReadJson<NovelConfig>(getConfigPath(dir))
  const phase = await determinePhase(dir)
  const detailed = args.detailed ?? false

  let report = `📊 小说项目状态\n${"=".repeat(40)}\n\n`
  report += `📂 项目目录: ${novelDir}\n\n`

  if (config) {
    report += `📖 书名: ${config.title}\n`
    report += `🏷️  类型: ${config.genre}\n`
    report += `🎯 目标字数: ${config.targetWords?.toLocaleString() ?? "未设定"}字\n`
    report += `📋 预计章节: ${config.chapterCount ?? "未设定"}章\n`
    report += `📅 创建时间: ${new Date(config.createdAt).toLocaleDateString("zh-CN")}\n\n`
  }

  const phaseLabels: Record<string, string> = {
    concept: "📝 故事概念",
    "world-building": "🌍 世界观构建",
    characters: "👤 角色设计",
    outline: "📋 大纲编写",
    scenes: "🎬 场景设计",
    writing: "✍️ 正文创作",
    completed: "✅ 已完成",
  }

  report += `📍 当前阶段: ${phaseLabels[phase] ?? phase}\n`
  report += `   （基于实质填写内容，模板占位不算完成）\n\n`

  type PhaseCheck = {
    key: string
    label: string
    check: () => Promise<boolean>
  }

  const phases: PhaseCheck[] = [
    { key: "concept", label: "故事概念", check: () => isDocFilled(dir, "concept") },
    { key: "world-building", label: "世界观", check: () => isDocFilled(dir, "world-building") },
    { key: "characters", label: "角色档案", check: () => isCharactersFilled(dir) },
    { key: "outline-brief", label: "简要大纲", check: () => isDocFilled(dir, "outline-brief") },
    { key: "outline-detailed", label: "详细大纲", check: () => isOutlineDetailedFilled(dir) },
    { key: "scenes", label: "场景列表", check: () => isScenesFilled(dir) },
  ]

  report += `📋 阶段进度:\n`
  for (const p of phases) {
    const done = await p.check()
    const pathHint =
      p.key === "outline-detailed"
        ? "outline-detailed.md 或 outline/"
        : p.key === "scenes"
          ? "scenes.md 或 scenes/"
          : p.key === "characters"
            ? "characters/profiles.md 或 characters/*.md"
            : undefined
    const icon = done ? "✅" : "⬜"
    report += `  ${icon} ${p.label}`
    if (!done && detailed && pathHint) report += ` （${pathHint}）`
    report += "\n"
  }

  // 场景进度：合并 scenes.md + scenes/*.md
  const sceneSources: string[] = []
  const mainScenes = await safeReadFile(getDocPath(dir, "scenes"))
  if (mainScenes) sceneSources.push(mainScenes)
  const scenesDir = join(novelDir, "scenes")
  if (existsSync(scenesDir)) {
    for (const f of await listMarkdownFiles(scenesDir)) {
      const c = await safeReadFile(join(scenesDir, f))
      if (c) sceneSources.push(c)
    }
  }
  if (sceneSources.length > 0) {
    const scenes = sceneSources.flatMap((c) => parseScenes(c))
    if (scenes.length > 0) {
      const completed = scenes.filter((s) => s.status === "completed").length
      const inProgress = scenes.filter((s) => s.status === "in-progress").length
      const total = scenes.length
      report += `\n🎬 场景进度:\n`
      report += `  ${progressBar(completed, total)}\n`
      if (inProgress > 0) {
        report += `  🔄 进行中: ${inProgress}个场景\n`
      }
    }
  }

  const chaptersDir = getChaptersDir(dir)
  if (existsSync(chaptersDir)) {
    const chapters = await listMarkdownFiles(chaptersDir)
    if (chapters.length > 0) {
      let totalWords = 0
      report += `\n✍️ 已写章节 (${chapters.length}章):\n`
      for (const ch of chapters) {
        const content = await safeReadFile(join(chaptersDir, ch))
        if (content && detailed) {
          const words = countWords(content)
          totalWords += words
          report += `  📄 ${ch}: ${words.toLocaleString()}字\n`
        } else if (content) {
          totalWords += countWords(content)
        }
      }
      report += `\n📊 总字数: ${totalWords.toLocaleString()}字`
      if (config?.targetWords) {
        const percent = Math.round((totalWords / config.targetWords) * 100)
        report += ` / ${config.targetWords.toLocaleString()}字 (${percent}%)`
      }
      report += "\n"
    }
  }

  // 拆分大纲提示
  const outlineDir = join(novelDir, "outline")
  if (existsSync(outlineDir)) {
    const parts = await listMarkdownFiles(outlineDir)
    if (parts.length > 0) {
      report += `\n📑 拆分大纲: outline/ 下 ${parts.length} 个文件\n`
    }
  }

  const foreshadow = await safeReadJson<{ items: ForeshadowEntry[] }>(getDocPath(dir, "foreshadow"))
  if (foreshadow && foreshadow.items.length > 0) {
    const planted = foreshadow.items.filter((f) => f.status === "planted").length
    const resolved = foreshadow.items.filter((f) => f.status === "resolved").length
    const pending = foreshadow.items.filter((f) => f.status === "pending").length
    report += `\n🎯 伏笔追踪: ${planted} 已埋设 | ${resolved} 已回收 | ${pending} 待处理\n`
  }

  return report
}
