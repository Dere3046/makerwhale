#!/usr/bin/env python3
"""Scan game/ folder and auto-generate games.json + js/games-data.js.

For each subdirectory in game/ that contains an index.html:
1. Read game/{folder}/game.json (if exists) — contributor-provided metadata
2. Fall back to auto-detection: extract <title> from index.html, guess tags/emoji

Contributors never edit games.json or js/games-data.js — those are fully auto-generated.
"""

import json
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
    "2d": "2D", "canvas": "2D", "terraria": "沙盒",
}
EMOJI_MAP = {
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


def load_game_json(folder: Path) -> dict | None:
    """Load per-game metadata from game/{folder}/game.json if it exists."""
    meta_path = folder / "game.json"
    if not meta_path.is_file():
        return None
    try:
        return json.loads(meta_path.read_text(encoding="utf-8"))
    except Exception as e:
        print(f"  [!] Invalid game.json in {folder.name}: {e}")
        return None


def extract_title(html_path: Path) -> str:
    """Extract <title> from index.html."""
    try:
        text = html_path.read_text(encoding="utf-8", errors="ignore")
        m = re.search(r"<title>(.+?)</title>", text, re.IGNORECASE)
        if m:
            return m.group(1).strip()
    except Exception:
        pass
    return ""


def guess_tags(folder_name: str) -> list:
    """Guess tags from folder name."""
    lower = folder_name.lower()
    tags = []
    for keyword, tag in TAG_MAP.items():
        if keyword in lower and tag not in tags:
            tags.append(tag)
    if not tags:
        tags.append("其他")
    return tags[:4]


def guess_emoji(folder_name: str) -> str:
    """Guess emoji from folder name."""
    lower = folder_name.lower()
    for keyword, emoji in EMOJI_MAP.items():
        if keyword in lower:
            return emoji
    return "🎮"


def build_entry(folder: Path, index_html: Path) -> dict:
    """Build a game manifest entry from a folder.

    Priority: game.json > auto-detection
    """
    folder_name = folder.name
    meta = load_game_json(folder)

    if meta:
        name = meta.get("name", folder_name)
        entry = {
            "id": folder_name,
            "folder": folder_name,
            "name": name,
            "emoji": meta.get("emoji", guess_emoji(folder_name)),
            "tags": meta.get("tags", guess_tags(folder_name)),
            "description": meta.get("description", ""),
        }
        if "name_en" in meta:
            entry["name_en"] = meta["name_en"]
        print(f"  [+] {folder_name} -> {name} (from game.json)")
    else:
        title = extract_title(index_html)
        name = title or folder_name
        entry = {
            "id": folder_name,
            "folder": folder_name,
            "name": name,
            "emoji": guess_emoji(folder_name),
            "tags": guess_tags(folder_name),
            "description": "",
        }
        print(f"  [+] {folder_name} -> {name} (auto-detected)")

    return entry


def scan_games() -> list:
    """Scan game/ directory and build manifest entries."""
    if not GAME_DIR.is_dir():
        print("[!] game/ directory not found")
        return []

    entries = []
    for item in sorted(GAME_DIR.iterdir()):
        if not item.is_dir():
            continue
        index_html = item / "index.html"
        if not index_html.is_file():
            print(f"  [~] Skipping {item.name} — no index.html")
            continue
        entries.append(build_entry(item, index_html))

    return entries


def write_manifest(entries: list):
    """Write games.json and js/games-data.js."""
    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(entries, f, ensure_ascii=False, indent=2)

    GAMES_JS_PATH.parent.mkdir(parents=True, exist_ok=True)
    js_content = "window.__GAMES__ = " + json.dumps(entries, ensure_ascii=False) + ";"
    GAMES_JS_PATH.write_text(js_content, encoding="utf-8")


def main():
    print("=== 鲸鱼工坊 Game Scanner ===\n")
    entries = scan_games()

    if not entries:
        print("No games found.")
        return

    write_manifest(entries)
    print(f"\n--- {len(entries)} games written ---")
    print("  games.json")
    print("  js/games-data.js")


if __name__ == "__main__":
    main()
