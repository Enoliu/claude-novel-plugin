# Claude Novel 用户手册

面向使用 Claude Code 写小说的作者。不需要了解插件源码。

| 项目 | 说明 |
|------|------|
| 插件 | `claude-novel` v1.0.0 |
| 数据 | 项目根目录下的 `.novel/` |
| 命令前缀 | `/claude-novel:`（以 `/help` 为准） |
| 开发者文档 | [DEVELOPER.md](./DEVELOPER.md) |

---

## 1. 安装（一次即可）

请开发者或你自己完成构建后：

```bash
cd /path/to/claude-novel-plugin/mcp
npm install && npm run build

claude plugin marketplace add /path/to/claude-novel-plugin
claude plugin install claude-novel@local-claude-novel -s user
```

验证：`claude plugin list` 中应有 `claude-novel@local-claude-novel`。

**重要：** 在小说项目的**根目录**打开 Claude Code，插件才会把 `.novel/` 建在正确位置。

---

## 2. 五分钟上手

```
/claude-novel:novel-init
```

按选择题填写书名、类型、篇幅、视角 → 自动生成 `.novel/`。

然后按顺序：

```
/claude-novel:novel-concept      # 故事核心
/claude-novel:novel-world        # 世界观
/claude-novel:novel-characters   # 角色
/claude-novel:novel-outline      # 大纲
/claude-novel:novel-scenes       # 场景
/claude-novel:write-chapter 1    # 写第 1 章
/claude-novel:novel-review 1     # 审第 1 章
/claude-novel:novel-status       # 看进度
```

不确定做到哪一步了：

```
/claude-novel:novel
```

会检测当前阶段并**只建议**下一步，不会擅自开写。

---

## 3. 工作流一览

```
概念 → 世界观 → 角色 → 大纲 → 场景 → 正文（循环）→ 审稿
```

| 阶段 | 你在做什么 | 命令 |
|------|------------|------|
| 概念 | 一句话故事、冲突、主题 | `/claude-novel:novel-concept` |
| 世界观 | 时代、地理、规则、力量体系 | `/claude-novel:novel-world` |
| 角色 | 主角/对手/配角与关系 | `/claude-novel:novel-characters` |
| 大纲 | 三幕骨架 + 逐章情节 | `/claude-novel:novel-outline` |
| 场景 | 每章拆成可写的场景 | `/claude-novel:novel-scenes` |
| 正文 | 一章一章写 | `/claude-novel:write-chapter N` |
| 审稿 | 一致性、文笔、节奏 | `/claude-novel:novel-review` |

建议：每阶段写完后自己确认再进下一阶段；写正文前会自动拉大纲/角色/伏笔等上下文。

---

## 4. 全部命令

| 命令 | 用法 | 作用 |
|------|------|------|
| `/claude-novel:novel` | 无参数 | 检测阶段，给建议 |
| `/claude-novel:novel-init` | `[书名]` | 新建项目 |
| `/claude-novel:novel-concept` | — | 故事概念 |
| `/claude-novel:novel-world` | — | 世界观 |
| `/claude-novel:novel-characters` | — | 角色 |
| `/claude-novel:novel-outline` | — | 大纲 |
| `/claude-novel:novel-scenes` | — | 场景 |
| `/claude-novel:novel-reality` | — | 从新闻/历史挖素材 |
| `/claude-novel:write-chapter` | **必须**带章节号，如 `1` | 写并保存一章 |
| `/claude-novel:novel-status` | — | 进度与字数 |
| `/claude-novel:novel-review` | `1` / `all` / `--focus=style` 等 | 审稿 |

选择题会弹出选项（AskUserQuestion），直接选即可。

---

## 5. 三个「写作助手」角色

你通常不用手动切换；命令会带上合适的行为。若用子代理：

| 角色 | 适合 |
|------|------|
| **策划** novel-planner | 概念到场景、搜现实素材 |
| **写手** novel-writer | 正文 |
| **编辑** novel-editor | 挑错、改节奏、一致性 |

风格都是「教练模式」：先给例子、多用选择题、少甩术语。

---

## 6. 你的稿子在哪

全部在项目下的 `.novel/`（可进 Git）：

```
.novel/
├── concept.md              # 概念
├── world-building.md       # 世界观
├── characters/             # 角色
├── outline-brief.md        # 简要大纲
├── outline-detailed.md     # 详细大纲（也可拆到 outline/ 按章）
├── scenes.md               # 场景（也可拆到 scenes/）
├── summary.md              # 前文摘要
├── foreshadow.json         # 伏笔
├── chapters/               # 正文 chapter-001.md …
├── reality-source.md       # 现实素材
└── wuxia/                  # 武侠类型才有：门派/功法/兵器
```

- 规划文档：对话里让助手改，或自己用编辑器改这些 Markdown  
- 正文：优先用 `/claude-novel:write-chapter`，会编号并统计字数  
- **模板里的「请填写」不算完成**；`novel-status` 只有真正写了内容才打勾  

### 长篇可以拆文件

| 内容 | 可以拆成 |
|------|----------|
| 详细大纲 | `.novel/outline/chapter-001.md` … |
| 场景 | `.novel/scenes/chapter-001.md` … |
| 角色 | `.novel/characters/林远.md` 这种一人一档 |

章节文件名请用三位数：`chapter-001.md`。

---

## 7. 写每一章时发生什么

`/claude-novel:write-chapter 3` 大致会：

1. 拉取第 3 章大纲、相关角色、上文摘要、上一章结尾、伏笔提醒  
2. 按大纲写正文（并尽量避开 AI 套话）  
3. 保存到 `chapters/chapter-003.md`  
4. 提醒/更新：角色状态、摘要、伏笔  

你只需：确认情节是否跑偏、改不满意的段落、决定是否进下一章。

---

## 8. 伏笔怎么理解

| 状态 | 含义 |
|------|------|
| 待处理 pending | 计划了还没写进正文 |
| 已埋设 planted | 正文里已经埋下 |
| 已回收 resolved | 已经揭晓/兑现 |
| 已放弃 abandoned | 不打算回收 |

写某一章时，助手会优先提醒：**本章必须处理**、**三章内到期**、**已埋设可呼应**；很远的计划不会一直刷屏。

---

## 9. 武侠与「现实映射」

**武侠：** 类型名带「武」「功夫」或选武侠时，会多出门派/功法/兵器设定文件，写作时会带上（填过之后）。

**现实映射：** `/claude-novel:novel-reality`  
从新闻、历史、身边观察取材，再**艺术化/陌生化**写进小说。

合规底线：

- 不要用真实姓名 + 容易对号入座的特征  
- 敏感话题谨慎处理  
- 建议保留「本故事纯属虚构」类说明  

---

## 10. 常见问题

**Q：命令找不到？**  
用完整前缀 `/claude-novel:…`，在 `/help` 里确认插件已加载。新开会话或 `/reload-plugins`。

**Q：一 init 进度就全绿？**  
应已修复。若仍全绿，让维护者重装插件（见开发者文档「升级」）。

**Q：写到一半换电脑？**  
拷贝整个项目（含 `.novel/`）即可。

**Q：想推倒重来？**  
备份后删除项目里的 `.novel/`，再 `/claude-novel:novel-init`。

**Q：字数怎么算？**  
中文按字、英文按词；`novel-status` 和保存章节时会显示。

**Q：能跳过场景直接写吗？**  
技术上可以，但不推荐；没有大纲/场景时上下文会很空，容易跑飞。

**Q：审稿 focus 怎么用？**  
例如：`/claude-novel:novel-review 5 --focus=consistency`（一致性）或 `style` / `pace` / `full`。

---

## 11. 推荐日常节奏

1. `/claude-novel:novel` 看卡在哪  
2. 规划期：一天推进一个阶段，确认后再往下  
3. 写作期：`write-chapter N` → 自己通读 → 必要时 `novel-review N` → 下一章  
4. 每写完几章：`novel-status` 看总字数与伏笔是否堆积  

祝写得顺。需要改插件行为或二次开发，见 [DEVELOPER.md](./DEVELOPER.md)。
