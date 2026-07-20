# 🐋 鲸鱼工坊

[English](README.md) | [中文](README.zh.md) | [日本語](README.ja.md) | [한국어](README.ko.md)

---

**鲸鱼工坊** 是一个零维护、社区驱动的 HTML5 游戏平台。任何人只需在 `game/` 下放入游戏文件夹，CI 就会**自动检测并上架**。无需手动注册，无合并冲突，无需人工维护。

## 添加你的游戏（只需 2 步）

1. 创建文件夹：`game/你的游戏名/`
2. 放入 `index.html`

完成。提交 PR，合并后：

- CI 自动扫描文件夹，提取 `<title>`，生成标签
- 你的游戏自动出现在平台首页
- **你永远不需要触碰 `games.json` 或任何全局文件**

## 可选：添加元数据

想给游戏配上漂亮的名称、描述和图标？在 `index.html` 旁边放一个 `game.json`：

```json
{
  "name": "我的游戏",
  "name_en": "My Game",
  "emoji": "🎮",
  "tags": ["动作", "2D"],
  "description": "一个有趣的游戏..."
}
```

所有字段均可选。没有 `game.json` 的话，扫描器会自动从 `index.html` 提取信息。

## 部署

**GitHub Pages:** Settings → Pages → Branch 选 `master`，文件夹选 `/ (root)` → Save

同样支持 Vercel / Netlify，连接仓库即可。

## 为什么零维护？

- 每个游戏独立文件夹 → **永远不会有合并冲突**
- 全局 `games.json` 由 CI **全自动生成** — 贡献者无需触碰
- 新增游戏自动检测，删除游戏自动清理
- 每个游戏的 `game.json` 可选 — 哪怕只有一个 `index.html` 也能上架

---

平台代码 MIT 开源 · 游戏版权归各自作者所有
