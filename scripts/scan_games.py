#!/usr/bin/env python3
"""Scan game/ folder and auto-generate/update games.json manifest.

For each subdirectory in game/ that contains an index.html:
- Extract <title> from index.html
- Preserve existing metadata (description, tags, emoji) if already in games.json
- Add new games with sensible defaults
- Remove entries for deleted game folders
"""

import json
import os
import re
from pathlib import Path

GAME_DIR = Path("game")
MANIFEST_PATH = Path("games.json")
GAMES_JS_PATH = Path("js/games-data.js")
TAG_MAP = {
    "survival": "生存", "raft": "生存", "survive": "生存",
    "rts": "RTS", "strategy": "策略", "war": "策略",
    "puzzle": "解谜", "physics": "物理", "rope": "物理",
    "sandbox": "沙盒", "action": "动作", "adventure": "冒险",
    "roguelike": "Roguelike", "dungeon": "Roguelike", "isaac": "Roguelike",
    "stealth": "潜行", "escape": "潜行", "prison": "潜行",
    "simulation": "模拟", "simulator": "模拟", "space": "模拟", "os": "模拟",
    "rebel": "策略", "plague": "策略", "rebellion": "策略",
    "3d": "3D", "three": "3D", "webgl": "3D",
    "2d": "2D", "canvas": "2D",
    "terraria": "沙盒",
}
EMOJI_PRESETS = {
    "survival": "🏝️", "raft": "🛟", "space": "🚀", "rocket": "🚀",
    "rts": "⚔️", "strategy": "🏰", "war": "⚔️",
    "puzzle": "🧩", "physics": "🎯", "rope": "🍬",
    "sandbox": "⛏️", "terraria": "⛏️", "build": "🔨",
    "roguelike": "👾", "dungeon": "🏰", "isaac": "😢",
    "stealth": "🥷", "escape": "🔓", "prison": "🔓",
    "os": "💻", "desktop": "💻", "simulator": "🕹️",
    "rebel": "🏢", "plague": "🦠", "rebellion": "🏴",
    "3d": "🎮", "2d": "🎮",
}


def extract_title(html_path: Path) -> str:
    """Extract <title> content from an HTML file."""
    try:
        text = html_path.read_text(encoding="utf-8", errors="ignore")
        m = re.search(r"<title>(.+?)</title>", text, re.IGNORECASE)
        if m:
            return m.group(1).strip()
    except Exception:
        pass
    return ""


def guess_tags(folder_name: str) -> list:
    """Guess tags based on folder name keywords (lowercase)."""
    lower = folder_name.lower()
    tags = []
    for keyword, tag in TAG_MAP.items():
        if keyword in lower and tag not in tags:
            tags.append(tag)
    if not tags:
        tags.append("其他")
    return tags[:4]


def guess_emoji(folder_name: str) -> str:
    """Guess an emoji based on folder name."""
    lower = folder_name.lower()
    for keyword, emoji in EMOJI_PRESETS.items():
        if keyword in lower:
            return emoji
    return "🎮"


def scan_games() -> list:
    """Scan game/ directory and build manifest entries."""
    if not GAME_DIR.is_dir():
        print(f"[!] game/ directory not found")
        return []

    entries = []
    for item in sorted(GAME_DIR.iterdir()):
        if not item.is_dir():
            continue
        index_html = item / "index.html"
        if not index_html.is_file():
            print(f"[~] Skipping {item.name} — no index.html")
            continue

        title = extract_title(index_html)
        folder = item.name
        name = title or folder
        tags = guess_tags(folder)
        emoji = guess_emoji(folder)

        entry = {
            "id": folder,
            "folder": folder,
            "name": name,
            "emoji": emoji,
            "tags": tags,
            "description": "",
        }

        entries.append(entry)
        print(f"[+] {folder} -> {name}")

    return entries


def load_existing() -> dict:
    """Load existing games.json and index by id."""
    if not MANIFEST_PATH.is_file():
        return {}
    try:
        with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        return {g["id"]: g for g in data}
    except Exception as e:
        print(f"[!] Failed to load existing games.json: {e}")
        return {}


def merge(new_entries, existing):
    """Merge scanned entries with existing metadata.

    Preserves: description, tags, emoji, name_en for existing games.
    Uses auto-detected: tags, emoji for new games.
    """
    existing_ids = set(existing.keys())
    new_ids = {g["id"] for g in new_entries}

    removed = existing_ids - new_ids
    added = new_ids - existing_ids
    for r in removed:
        print(f"[-] Removed: {r}")
    for a in added:
        print(f"[+] Added: {a}")

    merged = []
    for entry in new_entries:
        gid = entry["id"]
        if gid in existing:
            old = existing[gid]
            # Preserve user-defined fields
            entry["description"] = old.get("description", entry.get("description", ""))
            entry["tags"] = old.get("tags", entry.get("tags", []))
            entry["emoji"] = old.get("emoji", entry.get("emoji", "🎮"))
            if "name_en" in old:
                entry["name_en"] = old["name_en"]
            if old.get("name") and old["name"] != entry["name"]:
                entry["name"] = old["name"]
        merged.append(entry)

    return merged


def main():
    print("=== 鲸鱼工坊 Game Scanner ===\n")
    new_entries = scan_games()
    if not new_entries:
        print("No games found.")
        return

    existing = load_existing()
    merged = merge(new_entries, existing)

    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(merged, f, ensure_ascii=False, indent=2)

    GAMES_JS_PATH.parent.mkdir(parents=True, exist_ok=True)
    js_content = "window.__GAMES__ = " + json.dumps(merged, ensure_ascii=False) + ";"
    with open(GAMES_JS_PATH, "w", encoding="utf-8") as f:
        f.write(js_content)

    print(f"\n--- Done. {len(merged)} games written ---")


if __name__ == "__main__":
    main()
