/**
 * opencode-novel-plugin - Shared Utilities
 * 
 * 文件路径处理、文档解析、状态管理等通用工具函数
 */

import { readFile, writeFile, mkdir, readdir, stat, unlink } from "node:fs/promises"
import { join, resolve, relative } from "node:path"
import { existsSync } from "node:fs"

export { existsSync } from "node:fs"

// ============================================================
// 常量
// ============================================================

/** 小说项目数据目录 */
export const NOVEL_DIR = ".novel"

/** 文档类型 */
export type DocType =
  | "concept"
  | "world-building"
  | "characters"
  | "character-state"
  | "outline-brief"
  | "outline-detailed"
  | "scenes"
  | "summary"
  | "foreshadow"
  | "chapter"
  | "reality-source"
  | "sect"
  | "martial-art"
  | "weapon"

/** 工作流阶段 */
export type Phase = "concept" | "world-building" | "characters" | "outline" | "scenes" | "writing" | "completed"

/** 场景状态 */
export type SceneStatus = "pending" | "in-progress" | "completed"

/** 伏笔状态 */
export type ForeshadowStatus = "pending" | "planted" | "resolved" | "abandoned"

/** 角色状态 */
export type CharacterStatus = "active" | "deceased" | "missing" | "retired"

/** 角色类型 */
export type CharacterRole = "protagonist" | "supporting" | "antagonist" | "minor"

// ============================================================
// 路径工具
// ============================================================

/** 获取小说数据目录路径 */
export function getNovelDir(projectDir: string): string {
  return join(projectDir, NOVEL_DIR)
}

/** 获取项目配置文件路径 */
export function getConfigPath(projectDir: string): string {
  return join(getNovelDir(projectDir), "config.json")
}

/** 获取文档路径 */
export function getDocPath(projectDir: string, docType: DocType, name?: string): string {
  const base = getNovelDir(projectDir)
  switch (docType) {
    case "concept":
      return join(base, "concept.md")
    case "world-building":
      return join(base, "world-building.md")
    case "characters":
      return join(base, "characters", "profiles.md")
    case "character-state":
      return join(base, "characters", "state.json")
    case "outline-brief":
      return join(base, "outline-brief.md")
    case "outline-detailed":
      return join(base, "outline-detailed.md")
    case "scenes":
      return join(base, "scenes.md")
    case "summary":
      return join(base, "summary.md")
    case "foreshadow":
      return join(base, "foreshadow.json")
    case "sect":
      return join(base, "wuxia", "sects.md")
    case "martial-art":
      return join(base, "wuxia", "martial-arts.md")
    case "reality-source":
      return join(base, "reality-source.md")
    case "weapon":
      return join(base, "wuxia", "weapons.md")
    case "chapter":
      return join(base, "chapters", `${name}.md`)
    default:
      return join(base, `${docType}.md`)
  }
}

/** 获取章节目录 */
export function getChaptersDir(projectDir: string): string {
  return join(getNovelDir(projectDir), "chapters")
}

/** 章节号零填充文件名片段，如 1 → "001" */
export function padChapter(n: number): string {
  return String(n).padStart(3, "0")
}

/** 拆分大纲：.novel/outline/chapter-NNN.md */
export function getOutlineChapterPath(projectDir: string, chapterNumber: number): string {
  return join(getNovelDir(projectDir), "outline", `chapter-${padChapter(chapterNumber)}.md`)
}

/** 拆分场景：.novel/scenes/chapter-NNN.md */
export function getScenesChapterPath(projectDir: string, chapterNumber: number): string {
  return join(getNovelDir(projectDir), "scenes", `chapter-${padChapter(chapterNumber)}.md`)
}

/** 单人角色档案：.novel/characters/{name}.md */
export function getCharacterProfilePath(projectDir: string, name: string): string {
  return join(getNovelDir(projectDir), "characters", `${name}.md`)
}

// ============================================================
// 文件工具
// ============================================================

/** 安全读取文件，不存在返回 null */
export async function safeReadFile(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, "utf-8")
  } catch {
    return null
  }
}

/** 安全写入文件，自动创建目录 */
export async function safeWriteFile(filePath: string, content: string): Promise<void> {
  const dir = resolve(filePath, "..")
  if (!existsSync(dir)) {
    await mkdir(dir, { recursive: true })
  }
  await writeFile(filePath, content, "utf-8")
}

/** 安全读取 JSON 文件 */
export async function safeReadJson<T>(filePath: string): Promise<T | null> {
  const content = await safeReadFile(filePath)
  if (!content) return null
  try {
    return JSON.parse(content) as T
  } catch {
    return null
  }
}

/** 安全写入 JSON 文件 */
export async function safeWriteJson<T>(filePath: string, data: T): Promise<void> {
  await safeWriteFile(filePath, JSON.stringify(data, null, 2))
}

// ============================================================
// 解析工具
// ============================================================

/** 解析场景列表，返回带状态的场景 */
export function parseScenes(content: string): Array<{
  id: string
  title: string
  status: SceneStatus
  raw: string
}> {
  const scenes: Array<{ id: string; title: string; status: SceneStatus; raw: string }> = []
  const lines = content.split("\n")
  let currentScene: { id: string; title: string; status: SceneStatus; rawLines: string[] } | null = null

  for (const line of lines) {
    // 匹配场景标题，如 "### 1.1 场景标题" 或 "### 场景1.1 - 标题"
    const sceneMatch = line.match(/^###\s+(?:(?:场景|Scene)\s*)?(\d+(?:\.\d+)?)\s*[-–—]?\s*(.*)/)
    if (sceneMatch) {
      if (currentScene) {
        scenes.push({ ...currentScene, raw: currentScene.rawLines.join("\n") })
      }
      currentScene = {
        id: sceneMatch[1],
        title: sceneMatch[2].trim(),
        status: "pending",
        rawLines: [line],
      }
      continue
    }

    // 匹配 checkbox 状态
    const checkMatch = line.match(/^-\s+\[([ x\-])\]/)
    if (checkMatch && currentScene) {
      const flag = checkMatch[1]
      if (flag === "x") currentScene.status = "completed"
      else if (flag === "-") currentScene.status = "in-progress"
      else currentScene.status = "pending"
    }

    if (currentScene) {
      currentScene.rawLines.push(line)
    }
  }

  if (currentScene) {
    scenes.push({ ...currentScene, raw: currentScene.rawLines.join("\n") })
  }

  return scenes
}

/** 解析伏笔 JSON */
export interface ForeshadowEntry {
  id: string
  title: string
  content: string
  category: string
  status: ForeshadowStatus
  plantChapter?: number
  targetChapter?: number
  resolvedChapter?: number
  notes?: string
}

/** 解析角色状态 JSON */
export interface CharacterState {
  name: string
  status: CharacterStatus
  role: CharacterRole
  physicalState?: string
  mentalState?: string
  items?: string[]
  abilities?: string[]
  relationships?: Record<string, string>
  events?: string[]
  lastUpdatedChapter?: number
}

/** 解析项目配置 */
export interface NovelConfig {
  title: string
  genre: string
  theme?: string
  targetWords?: number
  chapterCount?: number
  narrativePerspective?: string
  createdAt: string
  updatedAt: string
  currentPhase: Phase
}

// ============================================================
// 完成度 / 模板启发式
// ============================================================

/** 仍像 init 占位模板（未实质填写） */
export function isTemplateLike(content: string): boolean {
  if (!content.trim()) return true
  if (/请填写|待填写|____+/.test(content)) return true

  const placeholders = content.match(/\[[^\]\n]{2,40}\]/g) ?? []
  const templateHits = placeholders.filter((p) =>
    /描述|请|主角|背景|核心|代价|常态|触发|两难|危机|最终|填写|类型|目标|冲突/.test(p),
  ).length
  if (templateHits >= 3) return true

  // 去掉标题与占位括号后，实质汉字过少 → 仍视为未填
  const stripped = content
    .replace(/^#+\s.*$/gm, "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/[>*`|_\-]/g, " ")
  const chinese = (stripped.match(/[一-鿿]/g) ?? []).length
  return chinese < 40
}

/** 内容是否已实质填写（非空且非模板占位） */
export function isContentFilled(content: string | null | undefined): boolean {
  if (!content || !content.trim()) return false
  return !isTemplateLike(content)
}

/** 从整本大纲中截取「## 第N章」小节 */
export function extractChapterSection(outline: string, chapterNum: number): string | null {
  const lines = outline.split("\n")
  let collecting = false
  const collected: string[] = []

  for (const line of lines) {
    const chapterHeader = line.match(/^##\s+第(\d+)章/)
    if (chapterHeader) {
      if (collecting) break
      if (parseInt(chapterHeader[1], 10) === chapterNum) {
        collecting = true
      }
    }
    if (collecting) collected.push(line)
  }

  return collected.length > 0 ? collected.join("\n") : null
}

/** 读取本章大纲：优先 outline/chapter-NNN.md，否则从 outline-detailed.md 截取 */
export async function readChapterOutline(
  projectDir: string,
  chapterNumber: number,
): Promise<string | null> {
  const split = await safeReadFile(getOutlineChapterPath(projectDir, chapterNumber))
  if (split && split.trim()) return split

  const full = await safeReadFile(getDocPath(projectDir, "outline-detailed"))
  if (full) return extractChapterSection(full, chapterNumber)
  return null
}

/** 读取本章场景：优先 scenes/chapter-NNN.md，否则 scenes.md */
export async function readChapterScenes(
  projectDir: string,
  chapterNumber: number,
): Promise<string | null> {
  const split = await safeReadFile(getScenesChapterPath(projectDir, chapterNumber))
  if (split && split.trim()) return split
  return safeReadFile(getDocPath(projectDir, "scenes"))
}

/** 目录下是否存在至少一个已实质填写的 .md */
export async function hasFilledMarkdownInDir(dir: string): Promise<boolean> {
  if (!existsSync(dir)) return false
  const files = await listMarkdownFiles(dir)
  for (const f of files) {
    const content = await safeReadFile(join(dir, f))
    if (isContentFilled(content)) return true
  }
  return false
}

/** 单文档是否已填写（文件存在且非模板） */
export async function isDocFilled(projectDir: string, docType: DocType): Promise<boolean> {
  const content = await safeReadFile(getDocPath(projectDir, docType))
  return isContentFilled(content)
}

/** 详细大纲是否完成：整本文件或 outline/ 下任一章 */
export async function isOutlineDetailedFilled(projectDir: string): Promise<boolean> {
  if (await isDocFilled(projectDir, "outline-detailed")) return true
  return hasFilledMarkdownInDir(join(getNovelDir(projectDir), "outline"))
}

/** 场景是否完成：scenes.md 或 scenes/ 下任一章 */
export async function isScenesFilled(projectDir: string): Promise<boolean> {
  if (await isDocFilled(projectDir, "scenes")) return true
  return hasFilledMarkdownInDir(join(getNovelDir(projectDir), "scenes"))
}

/** 角色阶段是否完成：profiles.md 或 characters/ 下除 state 外的实质档案 */
export async function isCharactersFilled(projectDir: string): Promise<boolean> {
  if (await isDocFilled(projectDir, "characters")) return true
  const charsDir = join(getNovelDir(projectDir), "characters")
  if (!existsSync(charsDir)) return false
  const files = await readdir(charsDir)
  for (const f of files) {
    if (!f.endsWith(".md") || f === "profiles.md") continue
    const content = await safeReadFile(join(charsDir, f))
    if (isContentFilled(content)) return true
  }
  return false
}

/** 已写章节数（chapters/*.md） */
export async function countWrittenChapters(projectDir: string): Promise<number> {
  const chaptersDir = getChaptersDir(projectDir)
  if (!existsSync(chaptersDir)) return 0
  const files = await listMarkdownFiles(chaptersDir)
  return files.length
}

// ============================================================
// 状态判断工具
// ============================================================

/**
 * 判断当前工作流阶段（基于实质完成度，不是文件是否存在）。
 * 阶段含义：返回「当前应做的阶段」。
 */
export async function determinePhase(projectDir: string): Promise<Phase> {
  const concept = await isDocFilled(projectDir, "concept")
  const world = await isDocFilled(projectDir, "world-building")
  const chars = await isCharactersFilled(projectDir)
  const outlineBrief = await isDocFilled(projectDir, "outline-brief")
  const outlineDetailed = await isOutlineDetailedFilled(projectDir)
  const scenes = await isScenesFilled(projectDir)
  const written = await countWrittenChapters(projectDir)

  if (scenes) {
    if (written > 0) return "writing"
    return "scenes"
  }
  if (outlineDetailed) return "scenes"
  if (outlineBrief) return "outline"
  if (chars && world) return "outline"
  if (concept) return "world-building"
  // concept 未填：仍停在 concept（即使模板文件已由 init 创建）
  if (!concept && existsSync(getNovelDir(projectDir))) return "concept"
  return "concept"
}

/** 伏笔分层：本章必须 / 即将到期 / 已埋设参考 */
export function partitionForeshadow(
  items: ForeshadowEntry[],
  chapterNum: number,
): {
  mustResolve: ForeshadowEntry[]
  upcoming: ForeshadowEntry[]
  planted: ForeshadowEntry[]
} {
  const mustResolve: ForeshadowEntry[] = []
  const upcoming: ForeshadowEntry[] = []
  const planted: ForeshadowEntry[] = []

  for (const f of items) {
    if (f.status === "resolved" || f.status === "abandoned") continue

    const target = f.targetChapter
    if (target === chapterNum && (f.status === "planted" || f.status === "pending")) {
      mustResolve.push(f)
      continue
    }
    if (
      target != null &&
      target > chapterNum &&
      target <= chapterNum + 3 &&
      (f.status === "planted" || f.status === "pending")
    ) {
      upcoming.push(f)
      continue
    }
    // 已埋设且无明确远期窗口外的 target：写作时参考
    if (f.status === "planted" && (target == null || target <= chapterNum + 3)) {
      planted.push(f)
    }
    // pending 且 target 很远 / 无 target：不注入，避免噪音
  }

  return { mustResolve, upcoming, planted }
}

/** 获取目录下所有 .md 文件列表 */
export async function listMarkdownFiles(dir: string): Promise<string[]> {
  if (!existsSync(dir)) return []
  const files = await readdir(dir)
  return files.filter((f) => f.endsWith(".md")).sort()
}

/** 统计章节字数 */
export function countWords(text: string): number {
  // 中文字符
  const chinese = text.match(/[\u4e00-\u9fff]/g)?.length ?? 0
  // 英文单词
  const english = text.match(/[a-zA-Z]+/g)?.length ?? 0
  return chinese + english
}

/** 格式化进度条 */
export function progressBar(completed: number, total: number, width = 20): string {
  if (total === 0) return "[" + "─".repeat(width) + "] 0%"
  const filled = Math.round((completed / total) * width)
  const bar = "█".repeat(filled) + "░".repeat(width - filled)
  const percent = Math.round((completed / total) * 100)
  return `[${bar}] ${percent}% (${completed}/${total})`
}
