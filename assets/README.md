# 그림 넣는 곳

원본 그림을 아래 이름의 PNG로 `assets/raw/`에 넣고 `python tools/prepare_images.py`를 실행하면,
배경을 지우고 가볍게 줄인 `assets/images/<이름>.webp`가 생겨 도형 대신 그 그림이 나옵니다.
코드는 고치지 않아도 됩니다. 자세한 방법은 `그림-제작-가이드.md`를 보세요.

| 파일 이름 | 무엇 | 권장 모양 |
|---|---|---|
| `arena_bg.png` | 경기장 배경 (가운데에 강) | 세로로 긴 그림, 약 720×915 |
| `tower_player.png` | 내 탑 (파랑) | 정사각형에 가까운 세로 |
| `tower_enemy.png` | 상대 탑 (빨강) | 〃 |
| `tower_rubble.png` | 무너진 탑 잔해 | 가로로 납작 |
| `unit_swordsman.png` | 검사 | 정사각형 |
| `unit_archer.png` | 궁수 | 정사각형 |
| `unit_giant.png` | 거인 | 정사각형 |
| `unit_base_player.png` | 내 유닛 발밑 고리 (파랑) | 가로 2:1 타원 |
| `unit_base_enemy.png` | 상대 유닛 발밑 고리 (빨강) | 〃 |
| `proj_arrow.png` | 화살 (오른쪽을 향하게) | 가로로 긴 |
| `proj_ball.png` | 탑이 쏘는 포탄 | 정사각형 |
| `card_frame.png` | 카드 바탕 | 200×272 비율 |
| `card_locked.png` | 잠긴 카드 칸 | 200×272 비율 |
| `fx_spark.png` | 불꽃 조각 (흰색, 게임이 색을 입힘) — 선택, 지금은 도형 사용 | 작은 정사각형 |
| `fx_ring.png` | 퍼지는 고리 (흰색) — 선택, 지금은 도형 사용 | 정사각형 |
| `unit_mage.png` | 화염 마법사 | 정사각형 |
| `unit_scout.png` | 정찰대 (한 명, 게임이 3명으로 씀) | 정사각형 |
| `unit_griffon.png` | 그리폰 기수 (하늘 유닛) | 정사각형 |
| `proj_fireball.png` | 불덩이 — 선택 | 정사각형 |

`js/art.js`의 `SHAPE_ONLY` 목록에 있는 그림(지금은 `fx_spark`, `fx_ring`과 새 유닛 3종·불덩이)은 파일을 불러오지 않고 바로 도형을 씁니다. 그림을 만들어 처리한 뒤 목록에서 지우세요.

## 그림을 넣었는데 안 나올 때

브라우저 개발자 도구(F12) → Console 탭에 이런 경고가 보입니다.

```
[art] 'unit_swordsman' 이미지를 불러오지 못해 도형으로 대체했습니다 → assets/images/unit_swordsman.webp
```

- `assets/raw/`의 파일 이름(소문자)이 맞는지, `prepare_images.py`를 실행했는지 확인하세요.
- `index.html`을 더블클릭해서 열면(주소가 `file://`) 브라우저가 그림 로딩을 막습니다. 반드시 로컬 서버로 여세요 (프로젝트 README 참고).

새 유닛을 `js/units.js`에 추가하면, 그 유닛의 `art` 이름으로 된 그림 자리도 자동으로 생깁니다.
