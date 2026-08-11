import {
  safeReadFile,
  safeReadJson,
  safeWriteJson,
  getDocPath,
  safeWriteFile,
  getConfigPath,
} from "../lib/utils.js"
import type { ForeshadowEntry, CharacterState } from "../lib/utils.js"
import type { ToolContext } from "../lib/context.js"

interface UpdateArgs {
  action: "character-state" | "summary" | "foreshadow" | "prompt"
  content: string
  chapterNumber?: number
}

export async function novelUpdateExecute(
  args: UpdateArgs,
  ctx: ToolContext,
): Promise<string> {
  const dir = ctx.directory

  switch (args.action) {
    case "character-state":
      return updateCharacterState(dir, args.content, args.chapterNumber)
    case "summary":
      return updateSummary(dir, args.content, args.chapterNumber)
    case "foreshadow":
      return updateForeshadow(dir, args.content)
    case "prompt":
      return getUpdatePrompt(dir, args.content, args.chapterNumber)
    default:
      return `❌ 未知更新类型: ${args.action}`
  }
}

async function updateCharacterState(
  dir: string,
  content: string,
  chapterNumber?: number,
): Promise<string> {
  const filePath = getDocPath(dir, "character-state")
  const current = await safeReadJson<{ characters: CharacterState[] }>(filePath)

  let updates: { updates: Array<{ name: string; changes: any }> }
  try {
    updates = JSON.parse(content)
  } catch {
    return `❌ 内容必须是有效的 JSON 格式: { "updates": [{ "name": "角色名", "changes": {...} }] }`
  }

  if (!updates.updates || !Array.isArray(updates.updates)) {
    return `❌ JSON 需包含 updates 数组: { "updates": [{ "name": "...", "changes": {...} }] }`
  }

  const characters = current?.characters ?? []

  for (const update of updates.updates) {
    const existing = characters.find((c) => c.name === update.name)
    if (existing) {
      if (update.changes.status) existing.status = update.changes.status
      if (update.changes.mentalState) existing.mentalState = update.changes.mentalState
      if (update.changes.physicalState) existing.physicalState = update.changes.physicalState
      if (update.changes.items) {
        if (update.changes.items.added) {
          existing.items = [...(existing.items ?? []), ...update.changes.items.added]
        }
        if (update.changes.items.removed) {
          existing.items = existing.items?.filter(
            (i) => !update.changes.items.removed.includes(i),
          )
        }
      }
      if (update.changes.abilities) {
        if (update.changes.abilities.added) {
          existing.abilities = [...(existing.abilities ?? []), ...update.changes.abilities.added]
        }
        if (update.changes.abilities.removed) {
          existing.abilities = existing.abilities?.filter(
            (a) => !update.changes.abilities.removed.includes(a),
          )
        }
      }
      if (update.changes.relationships) {
        existing.relationships = {
          ...(existing.relationships ?? {}),
          ...update.changes.relationships,
        }
      }
      if (update.changes.events) {
        existing.events = [...(existing.events ?? []), ...update.changes.events]
      }
      if (chapterNumber != null) {
        existing.lastUpdatedChapter = chapterNumber
      } else if (update.changes.lastUpdatedChapter != null) {
        existing.lastUpdatedChapter = update.changes.lastUpdatedChapter
      }
    } else {
      characters.push({
        name: update.name,
        status: update.changes.status ?? "active",
        role: update.changes.role ?? "supporting",
        physicalState: update.changes.physicalState ?? "",
        mentalState: update.changes.mentalState ?? "",
        items: update.changes.items?.added ?? [],
        abilities: update.changes.abilities?.added ?? [],
        relationships: update.changes.relationships ?? {},
        events: update.changes.events ?? [],
        lastUpdatedChapter: chapterNumber ?? update.changes.lastUpdatedChapter,
      })
    }
  }

  await safeWriteJson(filePath, { characters })
  const chNote = chapterNumber != null ? `（第${chapterNumber}章）` : ""
  return `✅ 角色状态已更新${chNote} (${updates.updates.length}个角色)`
}

/**
 * 摘要更新：
 * - 若提供 chapterNumber 且 content 为该章摘要正文 → 按「## 第N章」区块 upsert
 * - 若 content 以「## 第N章」开头 → 解析并 upsert 各章区块
 * - 否则整文件覆盖（兼容旧用法）
 */
async function updateSummary(
  dir: string,
  content: string,
  chapterNumber?: number,
): Promise<string> {
  const filePath = getDocPath(dir, "summary")
  const existing = (await safeReadFile(filePath)) ?? ""

  const trimmed = content.trim()
  const hasChapterHeaders = /^##\s+第\d+章/m.test(trimmed)

  if (chapterNumber != null && !hasChapterHeaders) {
    const block = `## 第${chapterNumber}章\n\n${trimmed}\n`
    const next = upsertChapterBlocks(existing, { [chapterNumber]: block })
    await safeWriteFile(filePath, next)
    return `✅ 前文摘要已更新（第${chapterNumber}章区块）`
  }

  if (hasChapterHeaders) {
    const blocks = parseChapterBlocks(trimmed)
    const next = upsertChapterBlocks(existing, blocks)
    await safeWriteFile(filePath, next)
    const nums = Object.keys(blocks)
      .map(Number)
      .sort((a, b) => a - b)
    return `✅ 前文摘要已更新（章节区块: ${nums.join(", ")}）`
  }

  await safeWriteFile(filePath, content)
  return `✅ 前文摘要已更新（整文件覆盖）`
}

function parseChapterBlocks(text: string): Record<number, string> {
  const parts = text.split(/(?=^##\s+第\d+章)/m)
  const out: Record<number, string> = {}
  for (const p of parts) {
    const m = p.match(/^##\s+第(\d+)章/)
    if (m) out[parseInt(m[1], 10)] = p.trimEnd() + "\n"
  }
  return out
}

function upsertChapterBlocks(
  existing: string,
  blocks: Record<number, string>,
): string {
  // 分离非章节前言 + 各章
  const parts = existing ? existing.split(/(?=^##\s+第\d+章)/m) : [""]
  let preface = ""
  const map = new Map<number, string>()

  for (const p of parts) {
    const m = p.match(/^##\s+第(\d+)章/)
    if (m) {
      map.set(parseInt(m[1], 10), p.trimEnd() + "\n")
    } else if (p.trim()) {
      preface += (preface ? "\n" : "") + p.trimEnd()
    }
  }

  for (const [n, body] of Object.entries(blocks)) {
    map.set(Number(n), body.endsWith("\n") ? body : body + "\n")
  }

  const sorted = [...map.entries()].sort((a, b) => a[0] - b[0])
  let out = preface ? preface.trimEnd() + "\n\n" : ""
  if (!out && sorted.length > 0) {
    out = `# 前文摘要\n\n`
  }
  for (const [, body] of sorted) {
    out += body.endsWith("\n") ? body : body + "\n"
    if (!out.endsWith("\n\n")) out += "\n"
  }
  return out.trimEnd() + "\n"
}

async function updateForeshadow(dir: string, content: string): Promise<string> {
  const filePath = getDocPath(dir, "foreshadow")
  const current = await safeReadJson<{ items: ForeshadowEntry[] }>(filePath)

  let operations: { items: ForeshadowEntry[] }
  try {
    operations = JSON.parse(content)
  } catch {
    return `❌ 内容必须是有效的 JSON 格式`
  }

  if (!operations.items || !Array.isArray(operations.items)) {
    return `❌ JSON 需包含 items 数组`
  }

  const items = current?.items ?? []
  let added = 0
  let updated = 0

  for (const item of operations.items) {
    const existing = item.id ? items.find((f) => f.id === item.id) : undefined
    if (existing) {
      Object.assign(existing, item)
      if (item.resolvedChapter) existing.resolvedChapter = item.resolvedChapter
      updated++
    } else {
      const newId = item.id || `F${items.length + 1}`
      items.push({
        ...item,
        id: newId,
        status: item.status ?? "pending",
      })
      added++
    }
  }

  await safeWriteJson(filePath, { items })

  return `✅ 伏笔追踪已更新\n   新增: ${added} | 更新: ${updated} | 总计: ${items.length}`
}

async function getUpdatePrompt(
  dir: string,
  promptType: string,
  chapterNumber?: number,
): Promise<string> {
  const { getPromptTemplate } = await import("../lib/prompts.js")
  const template = getPromptTemplate(promptType)
  if (!template) {
    return `❌ 未找到提示词模板: ${promptType}\n可用模板: character-state-update, summary-update, consistency-check`
  }

  const config = await safeReadJson<any>(getConfigPath(dir))
  const characters = await safeReadFile(getDocPath(dir, "characters"))

  let filled = template
  if (config) {
    filled = filled.replace(/\{title\}/g, config.title)
    filled = filled.replace(/\{genre\}/g, config.genre)
  }
  if (chapterNumber) {
    filled = filled.replace(/\{chapterNumber\}/g, String(chapterNumber))
  }
  if (characters) {
    filled = filled.replace(/\{charactersToTrack\}/g, "所有出场角色")
  }

  return `📝 提示词模板「${promptType}」:\n\n${filled}\n\n💡 请将上述提示词结合章节内容使用，获取更新数据后通过 novel_update 工具保存。\n   角色状态建议带 chapterNumber；摘要建议 content 使用「## 第N章」区块或传入 chapterNumber 做按章追加。`
}
