import {
  safeReadFile,
  safeReadJson,
  getDocPath,
  getChaptersDir,
  getConfigPath,
  getCharacterProfilePath,
  readChapterOutline,
  readChapterScenes,
  partitionForeshadow,
  listMarkdownFiles,
  padChapter,
  isContentFilled,
} from "../lib/utils.js"
import type { ForeshadowEntry, CharacterState, NovelConfig } from "../lib/utils.js"
import type { ToolContext } from "../lib/context.js"
import { join } from "node:path"
import { existsSync } from "node:fs"

interface ContextArgs {
  chapterNumber: number
  sceneId?: string
  includePrompts?: boolean
}

export async function novelContextExecute(
  args: ContextArgs,
  ctx: ToolContext,
): Promise<string> {
  const dir = ctx.directory
  const chapterNum = args.chapterNumber
  const includePrompts = args.includePrompts !== false

  let context = `📝 写作上下文构建 - 第${chapterNum}章\n${"=".repeat(50)}\n\n`

  const config = await safeReadJson<NovelConfig>(getConfigPath(dir))

  if (config) {
    context += `## 📖 项目信息\n`
    context += `书名: ${config.title}\n`
    context += `类型: ${config.genre}\n`
    context += `叙事视角: ${config.narrativePerspective ?? "第三人称有限"}\n`
    context += `目标字数: ${config.targetWords?.toLocaleString() ?? "未设定"}字\n\n`
  }

  // P0: 本章大纲（支持拆分文件）
  const chapterOutline = await readChapterOutline(dir, chapterNum)
  if (chapterOutline) {
    context += `## 📋 本章大纲 (P0 - 必须遵循)\n${chapterOutline}\n\n`
  }

  // 本章场景（可选）
  const chapterScenes = await readChapterScenes(dir, chapterNum)
  if (chapterScenes) {
    // 若是整本 scenes.md，尽量只截与本章相关的片段
    let sceneBlock = chapterScenes
    if (!chapterScenes.includes(`chapter-${padChapter(chapterNum)}`)) {
      const chHeader = chapterScenes.match(
        new RegExp(`(?:^|\\n)(##\\s*第\\s*${chapterNum}\\s*章[\\s\\S]*?)(?=\\n##\\s*第\\s*\\d+\\s*章|$)`),
      )
      if (chHeader) sceneBlock = chHeader[1].trim()
    }
    // 限制长度
    if (sceneBlock.length > 2500) {
      sceneBlock = sceneBlock.substring(0, 2500) + "\n...[已截断]"
    }
    context += `## 🎬 本章场景 (P0)\n${sceneBlock}\n\n`
  }

  // P1: 角色 — 优先本章大纲提及的角色 + 单人档案
  const profiles = await safeReadFile(getDocPath(dir, "characters"))
  const charState = await safeReadJson<{ characters: CharacterState[] }>(getDocPath(dir, "character-state"))
  const mentioned = collectMentionedNames(chapterOutline ?? "", profiles, charState)

  const characterBlocks: string[] = []
  if (mentioned.length > 0) {
    for (const name of mentioned) {
      const solo = await safeReadFile(getCharacterProfilePath(dir, name))
      if (solo) {
        characterBlocks.push(trimBlock(solo, 1200))
        continue
      }
      // 从 profiles 中截取该角色小节
      if (profiles) {
        const section = extractNamedSection(profiles, name)
        if (section) characterBlocks.push(trimBlock(section, 1200))
      }
    }
  }

  if (characterBlocks.length > 0) {
    context += `## 👤 本章相关角色档案 (P1 - 重要)\n`
    context += characterBlocks.join("\n\n") + "\n\n"
  } else if (profiles) {
    context += `## 👤 角色档案 (P1 - 重要)\n`
    context += trimBlock(profiles, 3000) + "\n\n"
  } else {
    // 尝试 characters/*.md 全部
    const charsDir = join(dir, ".novel", "characters")
    if (existsSync(charsDir)) {
      const files = await listMarkdownFiles(charsDir)
      const parts: string[] = []
      for (const f of files) {
        if (f === "profiles.md") continue
        const c = await safeReadFile(join(charsDir, f))
        if (c) parts.push(trimBlock(c, 800))
        if (parts.join("\n").length > 3000) break
      }
      if (parts.length > 0) {
        context += `## 👤 角色档案 (P1 - 重要)\n${parts.join("\n\n")}\n\n`
      }
    }
  }

  if (charState && charState.characters.length > 0) {
    context += `## 🔄 角色当前状态 (P1 - 重要)\n`
    const list =
      mentioned.length > 0
        ? charState.characters.filter((c) => mentioned.includes(c.name))
        : charState.characters
    const show = list.length > 0 ? list : charState.characters
    for (const c of show) {
      context += `**${c.name}** (${c.role}): ${c.mentalState ?? "正常"}`
      if (c.lastUpdatedChapter != null) context += ` · 更新至第${c.lastUpdatedChapter}章`
      context += "\n"
      if (c.items && c.items.length > 0) context += `  物品: ${c.items.join(", ")}\n`
      if (c.physicalState) context += `  身体: ${c.physicalState}\n`
    }
    context += "\n"
  }

  if (chapterNum > 1) {
    const summary = await safeReadFile(getDocPath(dir, "summary"))
    if (summary) {
      // 优先最近若干章摘要，避免全文过长
      const compact = compactSummary(summary, chapterNum, 5)
      context += `## 📚 前文摘要 (P2 - 参考)\n${compact}\n\n`
    }

    const prevPadded = padChapter(chapterNum - 1)
    const prevChapterPath = join(getChaptersDir(dir), `chapter-${prevPadded}.md`)
    const prevChapter = await safeReadFile(prevChapterPath)
    if (prevChapter) {
      const tail = prevChapter.slice(-1500)
      context += `## 📖 上一章末尾内容 (P1 - 衔接)\n${tail}\n\n`
    }
  }

  // 伏笔分层
  const foreshadow = await safeReadJson<{ items: ForeshadowEntry[] }>(getDocPath(dir, "foreshadow"))
  if (foreshadow && foreshadow.items.length > 0) {
    const { mustResolve, upcoming, planted } = partitionForeshadow(foreshadow.items, chapterNum)
    if (mustResolve.length + upcoming.length + planted.length > 0) {
      context += `## 🎯 伏笔提醒 (P2 - 参考)\n`
      if (mustResolve.length > 0) {
        context += `### ⚠️ 本章必须处理\n`
        for (const f of mustResolve) {
          context += `🔴 [${f.id}] ${f.title}: ${f.content}\n`
          if (f.targetChapter) context += `   目标回收: 第${f.targetChapter}章\n`
        }
      }
      if (upcoming.length > 0) {
        context += `### 即将到期（3章内）\n`
        for (const f of upcoming) {
          context += `⏰ [${f.id}] ${f.title}: ${f.content}\n`
          if (f.targetChapter) context += `   目标回收: 第${f.targetChapter}章\n`
        }
      }
      if (planted.length > 0) {
        context += `### 已埋设（可呼应）\n`
        for (const f of planted) {
          context += `🌱 [${f.id}] ${f.title}: ${f.content}\n`
        }
      }
      context += "\n"
    }
  }

  const martialArts = await safeReadFile(getDocPath(dir, "martial-art"))
  if (isContentFilled(martialArts)) {
    context += `## ⚔️ 功法体系 (P1 - 武侠专属)\n`
    context += trimBlock(martialArts!, 3000) + "\n\n"
  }

  const sects = await safeReadFile(getDocPath(dir, "sect"))
  if (isContentFilled(sects)) {
    context += `## 🏯 门派势力 (P1 - 武侠专属)\n`
    context += trimBlock(sects!, 2000) + "\n\n"
  }

  const weapons = await safeReadFile(getDocPath(dir, "weapon"))
  if (isContentFilled(weapons)) {
    context += `## 🗡️ 兵器谱 (P2 - 武侠专属)\n`
    context += trimBlock(weapons!, 2000) + "\n\n"
  }

  const realitySource = await safeReadFile(getDocPath(dir, "reality-source"))
  if (isContentFilled(realitySource)) {
    context += `## 🌍 现实映射素材 (P1 - 创作源泉)\n`
    context += trimBlock(realitySource!, 3000) + "\n\n"
  }

  if (includePrompts) {
    const { getPromptTemplate, fillPrompt } = await import("../lib/prompts.js")
    const templateKey = chapterNum === 1 ? "chapter-write" : "chapter-continue"
    const template = getPromptTemplate(templateKey)
    if (template && config) {
      const prompt = fillPrompt(template, {
        projectTitle: config.title,
        genre: config.genre,
        chapterNumber: String(chapterNum),
        chapterTitle: `第${chapterNum}章`,
        targetWordCount: String(Math.round((config.targetWords ?? 200000) / (config.chapterCount ?? 50))),
        narrativePerspective: config.narrativePerspective ?? "第三人称有限",
        chapterOutline: "[请从上方大纲中提取本章内容]",
        charactersInfo: "[请从上方角色档案中提取]",
        previousContext: chapterNum > 1 ? "[请参考上方前文摘要]" : "",
        foreshadowReminders: "[请参考上方伏笔提醒]",
        globalSummary: "[请参考上方前文摘要]",
        previousChapterSummary: chapterNum > 1 ? "[请从摘要中提取上一章概要]" : "",
        previousChapterTail: chapterNum > 1 ? "[请参考上方上一章末尾]" : "",
      })
      context += `## ✍️ 写作提示词模板\n\`\`\`\n${prompt}\n\`\`\`\n`
    }
  }

  return context
}

function trimBlock(text: string, max: number): string {
  if (text.length <= max) return text
  return text.substring(0, max) + "\n...[已截断]"
}

/** 从大纲/档案/状态里收集可能出场的角色名 */
function collectMentionedNames(
  outline: string,
  profiles: string | null,
  charState: { characters: CharacterState[] } | null,
): string[] {
  const candidates = new Set<string>()
  if (charState) {
    for (const c of charState.characters) {
      if (c.name) candidates.add(c.name)
    }
  }
  if (profiles) {
    // ## 角色名 / ### 角色名
    for (const m of profiles.matchAll(/^#{2,3}\s+([^\n#（(]{1,20})/gm)) {
      const name = m[1].trim().replace(/[：:].*$/, "").trim()
      if (name && !/角色|主角|配角|反派|关系|冲突|档案|总览/.test(name)) {
        candidates.add(name)
      }
    }
  }

  if (!outline || candidates.size === 0) {
    return [...candidates].slice(0, 8)
  }

  const mentioned = [...candidates].filter((name) => outline.includes(name))
  // 若一个都没匹配上，退回全部候选（截断）
  return (mentioned.length > 0 ? mentioned : [...candidates]).slice(0, 8)
}

function extractNamedSection(profiles: string, name: string): string | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const re = new RegExp(
    `(^#{2,3}\\s+${escaped}[^\\n]*\\n[\\s\\S]*?)(?=^#{2,3}\\s+|$)`,
    "m",
  )
  const m = profiles.match(re)
  return m ? m[1].trim() : null
}

/** 摘要压缩：保留总览 + 最近 keep 章 */
function compactSummary(summary: string, currentChapter: number, keep: number): string {
  const sections = summary.split(/(?=^##\s+第\d+章)/m)
  if (sections.length <= 1) {
    return summary.length > 4000 ? summary.slice(-4000) : summary
  }

  const overview: string[] = []
  const chapterSecs: Array<{ n: number; text: string }> = []

  for (const sec of sections) {
    const m = sec.match(/^##\s+第(\d+)章/)
    if (m) {
      chapterSecs.push({ n: parseInt(m[1], 10), text: sec })
    } else if (sec.trim()) {
      overview.push(sec.trim())
    }
  }

  const minKeep = Math.max(1, currentChapter - keep)
  const recent = chapterSecs.filter((s) => s.n >= minKeep && s.n < currentChapter)
  const parts = [...overview]
  if (recent.length < chapterSecs.filter((s) => s.n < currentChapter).length) {
    parts.push(`> （已省略第1–${minKeep - 1}章摘要，仅保留最近 ${keep} 章）`)
  }
  parts.push(...recent.map((s) => s.text.trim()))
  const out = parts.join("\n\n")
  return out.length > 4000 ? out.slice(-4000) : out
}
