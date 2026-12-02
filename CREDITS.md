# 만든 사람과 출처 (CREDITS)

## 게임
- 기획, 그림 방향: 아빠와 아들
- 캐릭터·탑·배경·카드 그림: Google Gemini로 만든 그림을 `tools/prepare_images.py`로 다듬음
- 게임 엔진: [Phaser 3](https://phaser.io) (MIT 라이선스)

## 글꼴 — SIL Open Font License 1.1 (무료, 상업적 사용 가능)

| 쓰는 곳 | 글꼴 | 만든 곳 | 라이선스 |
|---|---|---|---|
| 게임 화면 모든 글자 | [주아체 (Jua)](https://fonts.google.com/specimen/Jua) | 우아한형제들 (Copyright 2018 The Jua Project Authors) | [OFL 1.1](assets/fonts/OFL.txt) |

- `assets/fonts/jua-game.woff2`는 원본에서 게임에 쓰는 글자(약 400자)만 골라 담은 파일이다 (`tools/make_font.py`, 2MB → 약 75KB).
  예약된 글꼴 이름(Reserved Font Name)이 없는 글꼴이라 글자를 줄인 파일도 같은 이름으로 쓸 수 있다.
- 라이선스 전문은 글꼴 파일 옆 `assets/fonts/OFL.txt`에 함께 둔다.

## 소리 — 모두 CC0 (퍼블릭 도메인: 출처 표기 의무 없음, 감사의 뜻으로 적어 둠)

소리 파일은 `assets/sounds/`에 있고, 원본을 잘라 내고 음량을 맞춰 mp3로 바꿨다.

### Kenney (www.kenney.nl) — Creative Commons Zero (CC0)

| 게임 속 이름 | 원본 묶음 | 원본 파일 |
|---|---|---|
| `ui_click` (버튼) | [Interface Sounds](https://kenney.nl/assets/interface-sounds) | pluck_002 |
| `invalid` (놓을 수 없음) | Interface Sounds | error_006 |
| `merge` (합체) | Interface Sounds | confirmation_004 |
| `merge_max` (★★★ 합체) | Interface Sounds | confirmation_001 |
| `tick` (남은 10초) | Interface Sounds | tick_002 |
| `card_pick` (카드 고르기) | [Casino Audio](https://kenney.nl/assets/casino-audio) | card-slide-8 |
| `card_drag` (카드 집기) | Casino Audio | card-slide-6 |
| `deck_reveal` (덱 공개) | Casino Audio | card-fan-1 |
| `deploy` (유닛 놓기) | [RPG Audio](https://kenney.nl/assets/rpg-audio) | cloth3 |
| `deploy_griffon` (그리폰 등장) | RPG Audio | cloth2 |
| `sword_hit` (칼 공격) | RPG Audio | knifeSlice |
| `arrow_shoot` (화살 쏘기) | RPG Audio | drawKnife2 |
| `deploy_scout` (정찰대 등장) | [Impact Sounds](https://kenney.nl/assets/impact-sounds) | footstep_grass_000 |
| `deploy_giant` (거인 등장·공격) | Impact Sounds | impactWood_heavy_000 |
| `arrow_hit` (화살 맞음) | Impact Sounds | impactWood_light_000 |
| `cannon_fire` (탑 포격) | Impact Sounds | impactPlate_medium_001 |
| `cannon_hit` (포탄 맞음) | Impact Sounds | impactMetal_medium_000 |
| `unit_die` (유닛 쓰러짐) | Impact Sounds | impactSoft_medium_000 |
| `fire_cast` (불덩이 발사) | [Sci-fi Sounds](https://kenney.nl/assets/sci-fi-sounds) | thrusterFire_002 (0.05~0.65초) |
| `fire_boom` (불덩이 폭발) | Sci-fi Sounds | explosionCrunch_000 |
| `tower_down` (탑 무너짐) | Sci-fi Sounds | lowFrequency_explosion_000 + explosionCrunch_001 겹침 |
| `start` (전투 시작) | [Music Jingles](https://kenney.nl/assets/music-jingles) | jingles_STEEL16 |
| `win` (승리) | Music Jingles | jingles_STEEL02 |
| `lose` (패배) | Music Jingles | jingles_STEEL07 |
| `draw` (무승부) | Music Jingles | jingles_STEEL05 |

### OpenGameArt.org — CC0

| 게임 속 이름 | 곡 | 만든 사람 |
|---|---|---|
| `music_menu` (시작·카드 고르기 화면) | [Menu Music](https://opengameart.org/content/menu-music) | mrpoly |
| `music_battle` (전투) | [Determined Pursuit (epic orchestra loop)](https://opengameart.org/content/determined-pursuit-epic-orchestra-loop) | Emma_MA |

각 페이지에서 라이선스가 CC0인 것을 확인하고 받았다 (2026-11-28).

### 랜덤 로얄이 직접 만든 소리 — CC0 (퍼블릭 도메인으로 공개)

RR-12(2026-12-02)에서 녹음·외부 파일 없이 코드로 합성했다 (`tools/make_sfx.py`: 사인파·삼각파·정해진 씨앗의 잡음, 짧은 울림).
누구나 자유롭게 써도 된다 (CC0 1.0).

| 게임 속 이름 | 쓰는 곳 | 길이 |
|---|---|---|
| `coin` | 동전이 위 띠에 닿을 때, 트로피 길 받기, 상자 보너스, 결과 골드 | 0.45초 |
| `levelup` | 카드 레벨업 팡파르 | 1.5초 |
| `new_card` | 새 카드! 징글 | 1.1초 |
| `new_arena` | 새 아레나! 징글 | 1.9초 |
| `ui_soft` | 모든 버튼을 누르는 순간 (부드러운 퐁) | 0.09초 |
| `tower_wake` | 본진 탑이 깨어날 때 | 0.9초 |
| `double_energy` | 남은 30초 에너지 2배 시작 | 1.0초 |
| `overtime` | 연장전 시작 | 1.2초 |

음량은 기존 Kenney 소리와 비슷하게(통합 음량 약 −22~−25 LUFS, 최고 −6~−11 dBFS) 맞췄다.
