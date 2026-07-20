# 🐋 MakerWhale

[English](README.md) | [中文](README.zh.md) | [日本語](README.ja.md) | [한국어](README.ko.md)

---

**MakerWhale**은 유지보수가 필요 없는 커뮤니티 주도 HTML5 게임 플랫폼입니다. `game/` 폴더에 게임을 추가하면 CI가 **자동으로 감지하여 게시**합니다. 수동 등록 불필요, 머지 충돌 없음, 유지보수 없음.

## 게임 추가 방법 (2단계)

1. `game/게임이름/` 폴더 생성
2. 그 안에 `index.html` 배치

완료. PR을 제출하고 머지되면:

- CI가 폴더를 스캔하여 `<title>`을 추출하고 태그 생성
- 게임이 자동으로 플랫폼에 표시
- **`games.json`이나 글로벌 파일을 편집할 필요가 전혀 없습니다**

## 선택: 메타데이터 추가

게임에 이름, 설명, 이모지를 추가하려면 `index.html` 옆에 `game.json`을 추가하세요:

```json
{
  "name": "내 게임",
  "name_en": "My Game",
  "emoji": "🎮",
  "tags": ["动作", "2D"],
  "description": "재미있는 게임..."
}
```

모든 필드는 선택사항입니다. `game.json`이 없으면 스캐너가 `index.html`에서 자동 감지합니다.

## 배포

**GitHub Pages:** Settings → Pages → Branch: `master`, 폴더: `/ (root)` → Save

Vercel / Netlify에서도 작동합니다. 저장소를 연결하면 됩니다.

## 왜 유지보수 불필요?

- 각 게임은 독립된 폴더 → **머지 충돌이 발생하지 않음**
- 글로벌 `games.json`은 CI가 **완전 자동 생성** — 기여자가 편집할 필요 없음
- 새 게임은 자동 감지, 삭제된 게임은 자동 정리
- 각 게임의 `game.json`은 선택사항 — `index.html` 하나만으로도 게시 가능

---

플랫폼 코드: MIT · 게임 저작권은 각 저작자에게 있습니다
