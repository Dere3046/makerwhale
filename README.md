<p align="center">
  <img src="https://img.shields.io/badge/games-11-brightgreen" alt="games">
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="license">
  <img src="https://img.shields.io/badge/PRs-welcome-orange" alt="PRs">
  <img src="https://img.shields.io/badge/maintenance-zero-brightgreen" alt="zero maintenance">
</p>

---

<h1 align="center">🐋 MakerWhale</h1>
<p align="center"><strong>HTML5 Game Platform</strong> · Community-Driven · Open Source · Auto-Publish · Zero Maintenance</p>

---

[English](README.md) | [中文](README.zh.md) | [日本語](README.ja.md) | [한국어](README.ko.md)

---

**MakerWhale** is a zero-maintenance, community-driven HTML5 game platform. Anyone can contribute a game — just drop a folder under `game/`, and CI **automatically detects and publishes** it. No manual registration, no merge conflicts, no maintenance burden.

## Add Your Game (2 Steps)

1. Create a folder: `game/your-game-name/`
2. Put an `index.html` inside it

That's it. Submit a PR, and once merged:

- CI scans your folder, extracts the `<title>`, generates tags
- Your game appears on the platform automatically
- **You never touch `games.json` or any global file**

## Optional: Add Metadata

To give your game a nice name, description, and emoji, add a `game.json` next to your `index.html`:

```json
{
  "name": "My Game",
  "name_en": "My Game",
  "emoji": "🎮",
  "tags": ["动作", "2D"],
  "description": "A fun game about..."
}
```

All fields are optional. Without `game.json`, the scanner auto-detects from your `index.html`.

## Deploy

**GitHub Pages:** Settings → Pages → Branch: `master`, folder: `/ (root)` → Save

Also works on Vercel / Netlify — just connect the repo.

## Why Zero Maintenance?

- Each game lives in its own folder → **no merge conflicts**
- Global `games.json` is **fully auto-generated** by CI — contributors never touch it
- New games are auto-detected; removed games are auto-cleaned
- Per-game `game.json` is optional — even a bare `index.html` works

---

Platform code: MIT · Games copyright belongs to their respective authors.
