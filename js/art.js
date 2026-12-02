// 그림 관리.
//
// 게임은 모든 그림을 "이미지 키"로 부른다 (예: 'unit_swordsman', 'tower_player').
// 시작할 때 assets/images/<키>.webp 를 불러오고,
//   - 파일이 있으면 그 그림을 쓰고
//   - 없거나 불러오지 못하면 아래 fallback 함수로 도형을 그려 같은 키로 등록한다.
// 그래서 나중에 그림을 넣을 때는 코드를 고칠 필요 없이 파일만 넣으면 된다.
// 그림 크기는 자유. 게임이 아래 "그림 배치표"의 크기에 맞춰 줄이거나 늘린다(가로세로 비율은 유지).

const ART = (() => {
  const IMAGE_DIR = 'assets/images/';
  const IMAGE_EXT = '.webp'; // tools/prepare_images.py 가 가벼운 WebP 로 저장한다

  // 일부러 그림을 만들지 않고 도형을 쓰는 키. 파일을 불러오지 않아서 콘솔에 404 가 생기지 않는다.
  // 나중에 그림을 만들어 넣으면 여기서 그 키를 지우면 된다.
  const SHAPE_ONLY = [
    'fx_spark', 'fx_ring', 'fx_beam', 'fx_glow', 'fx_shadow',
    'proj_fireball', // 불덩이 그림은 선택 (만들면 여기서 지운다)
    'chest_closed', 'chest_open', // 승리 상자 (그림을 만들면 여기서 지운다. 배치표 chest_* 크기)
    // RR-15: 옛 탑 그림(tower_player/enemy.webp)은 RR-13 새 탑 그림이 들어온 뒤 화면에 쓰지 않아 불러오지 않는다.
    //   배치표의 tower_player / tower_enemy 줄은 그대로 둔다 — 판정에 쓰는 shootY·hitY 가 거기 있다 (Tower.js)
    'tower_player', 'tower_enemy',
    // (RR-11: 새 카드 6장 + 아기 거북 + 발사체 2개 + 트로피·골드 아이콘은 그림이 들어와서 여기서 뺐다)
  ];

  // 아직 그림이 없는 키 (불러오지도, 도형으로 만들지도 않는다 → 아래 arenaBg 가 대신 arena_bg 를 쓴다).
  // 그림을 assets/images/<키>.webp 로 넣고 여기서 키를 지우면 바로 그 그림이 쓰인다.
  // (RR-13: 아레나 2·3 배경이 들어와서 비웠다)
  const NOT_YET = [];

  // ==================================================================
  // 그림 배치표: 각 그림을 화면에 "얼마나 크게, 어디에" 그릴지.
  // 그림을 넣은 뒤 크기나 위치가 어긋나면 여기 숫자만 고치면 된다.
  //
  //   width  그림 가로 크기 (세로는 그림 비율대로 자동으로 정해짐)
  //   y      그림 중심의 위아래 위치 (음수 = 위로, 양수 = 아래로)
  //
  // ※ 그림 크기와 판정용 크기는 따로다.
  //    이 표는 "보이는 그림"만 바꾼다. 부딪힘·사거리·합체·탑 조준에 쓰는 실제 몸 크기는
  //    유닛은 units.js 의 radius, 탑은 config.js 의 TOWER.RADIUS 이고 이 표와 상관없이 움직인다.
  //    그림만 키우고 싶으면 radius 는 그대로 두고 여기 width 만 바꾼다.
  // ==================================================================

  // 유닛 기본값. 숫자는 "몸 반지름(radius)의 몇 배"라서, 합체로 radius 가 1.3배 커지면 그림도 같이 커진다.
  // units.js 에 새 유닛을 추가하면 이 값으로 자동 등록된다 (따로 바꾸려면 아래 표에 그 유닛 키를 추가).
  //   hpBarY  체력 바 높이 (★ 표시는 그보다 16px 위)
  //   shootY  화살 같은 발사체가 나가는 높이 (원거리 유닛만 씀)
  const UNIT_DEFAULT = { width: 2.3, y: -0.25, hpBarY: -1.55, shootY: -0.4 };

  const PLACEMENT = {
    // ---- 유닛 (숫자 × radius) ----
    unit_swordsman: { ...UNIT_DEFAULT },
    unit_archer: { ...UNIT_DEFAULT },
    unit_giant: { ...UNIT_DEFAULT },
    unit_mage: { ...UNIT_DEFAULT },
    // 정찰대는 판정 몸(radius 14)이 작아서, 3마리로 나와도 얼굴과 청록색이 보이게 그림만 조금 크게
    unit_scout: { ...UNIT_DEFAULT, width: 2.8, hpBarY: -2.15 },
    // 하늘 유닛: lift = 땅(발밑 고리)에서 그림을 얼마나 띄울지 (radius 의 배수). 체력 바도 같이 올라간다.
    // 그리폰은 날개를 펼친 가로로 넓은 그림이라 폭을 넉넉히(3.4배) 줘야 몸이 다른 유닛만큼 보인다.
    // 발밑 고리(그림자)와 발 사이가 떠 보이도록 lift 를 크게.
    unit_griffon: { ...UNIT_DEFAULT, width: 3.4, lift: 1.5, hpBarY: -2.0 },
    // 새 카드 (RR-11 그림에 맞춘 값)
    //   방패병은 큰 방패로 옆으로 넓고, 돌격병은 망치까지 넓어서 폭을 조금 더 준다
    unit_shield: { ...UNIT_DEFAULT, width: 2.6, hpBarY: -1.6 },
    unit_healer: { ...UNIT_DEFAULT, width: 2.5, hpBarY: -1.65 },
    unit_frost: { ...UNIT_DEFAULT, width: 2.2, hpBarY: -1.7 },
    unit_charger: { ...UNIT_DEFAULT, width: 2.6, hpBarY: -1.6 },
    // 연 궁수: 연을 펼친 넓은 그림 + 하늘에 띄움 (그리폰처럼)
    unit_kite: { ...UNIT_DEFAULT, width: 3.2, lift: 1.6, hpBarY: -2.05 }, // lift 는 화살이 노리는 높이에도 쓰여 판정에 영향 → RR-10 값 그대로
    // 바위 거북: 낮고 넓은 그림, 아기 거북: 작고 통통
    unit_turtle: { ...UNIT_DEFAULT, width: 2.7, y: -0.15, hpBarY: -1.35 },
    unit_turtle_baby: { ...UNIT_DEFAULT, width: 2.7, y: -0.1, hpBarY: -1.35 },
    // 유닛 발밑 팀 고리 (숫자 × radius, 유닛 중심 기준)
    unit_base_player: { width: 2.6, y: 0.75 },
    unit_base_enemy: { width: 2.6, y: 0.75 },

    // ---- 탑 (픽셀, 탑 중심 기준. 탑 중심 좌표는 config.js LAYOUT) ----
    //   shootY  포탄이 나가는 높이       hitY    적이 탑을 조준하는 높이
    //   damageY 데미지 숫자가 뜨는 높이  boomY   무너질 때 폭발 중심 높이
    //   hpBarY  체력 바 높이 (상대 탑은 경기장 쪽인 아래, 내 탑은 위)
    //   hpTextY 체력 숫자 높이 (체력 바 기준)
    // 세로로 긴 탑 그림(약 3:5, 가로 130 → 세로 약 217px)에 맞춘 값.
    //   가로 130: 바위 받침 폭이 판정 지름(TOWER.RADIUS 56 × 2 = 112)과 비슷해진다.
    //   y -5: 상대 탑 꼭대기(수정)가 상단바(70) 아래, 내 탑 바닥이 전장 끝(985) 위에 온다.
    //   ※ shootY·hitY 는 포탄 출발·조준 높이라 판정에 쓰인다 → 아래 RR-13 탑 그림에서도 이 두 줄의 값을 그대로 쓴다.
    tower_player: { width: 130, y: -5, shootY: -45, hitY: 0, damageY: -60, boomY: 0, hpBarY: -124, hpTextY: -22 },
    tower_enemy: { width: 130, y: -5, shootY: -45, hitY: 0, damageY: -60, boomY: 0, hpBarY: 112, hpTextY: 24 },
    // RR-13 병사가 서는 탑 (본진/날개 × 내 편/상대). 그림 크기·위치·체력 바 등 "보이는 것"만 정한다.
    //   (탑 크기 배율 CONFIG.TOWER.SCALE 을 곱하기 전 값. 판정용 shootY·hitY 는 위 tower_player/enemy 값)
    //   width·y     탑 그림 폭과 그림 가운데 높이 (탑 중심 기준)
    //   shadowY     바위 받침 아래 그림자 높이
    //   soldierX·soldierY  병사 발 위치    soldierH  병사 키
    //   zzX·zzY     본진 탑이 잠들었을 때 "Zz" 위치
    // 받침: 배경 그림의 돌 받침 윗면 가운데가 탑 중심(config.js LAYOUT.TOWERS)에 오도록 배경을 맞춰 두었다
    //   (tools/prepare_images.py ARENA_FEATURES). 탑 몸통 바닥(그림 높이 76~77%)이 받침 윗면 앞쪽에 오고,
    //   상대 본진 꼭대기(그림 5%)가 전장 위 끝(y 0) 안에 들어오는 가장 큰 크기 (본진 폭 139 = 옛 탑과 같음).
    //   병사 발: 본진은 큰 지붕 앞끝(그림 28%), 날개는 성가퀴 위(그림 29%).
    tower_main_player: { width: 129, y: -15, shadowY: 70, damageY: -60, boomY: -10, hpBarY: -113, hpTextY: -22, soldierX: 0, soldierY: -57, soldierH: 46, zzX: 44, zzY: -88 },
    tower_main_enemy: { width: 129, y: -15, shadowY: 70, damageY: -60, boomY: -10, hpBarY: 81, hpTextY: 22, soldierX: 0, soldierY: -57, soldierH: 46, zzX: 44, zzY: -88 },
    tower_wing_player: { width: 122, y: -35, shadowY: 70, damageY: -70, boomY: -20, hpBarY: -156, hpTextY: -24, soldierX: 0, soldierY: -85, soldierH: 56 },
    tower_wing_enemy: { width: 122, y: -35, shadowY: 70, damageY: -70, boomY: -20, hpBarY: 85, hpTextY: 26, soldierX: 0, soldierY: -85, soldierH: 56 },
    // 잔해: 바위 받침의 폭(약 110px)과 바닥(탑 중심 +93)이 탑 그림과 같아지게 맞춘 값
    tower_rubble: { width: 124, y: 56 },

    // ---- 발사체 (픽셀) ----
    proj_arrow: { width: 40 },
    proj_ball: { width: 22 },
    proj_fireball: { width: 30 },
    proj_heal: { width: 30 },
    proj_frost: { width: 48 },

    // ---- 아이콘 (픽셀, 가로) ----
    icon_trophy: { width: 36 },
    icon_gold: { width: 36 },

    // ---- 카드 (가로 200px 카드 기준 픽셀. 전투 화면의 작은 카드는 비율대로 줄어든다) ----
    //   icon*  카드 안 유닛 그림 위치와 들어갈 상자 크기(가로·세로 중 먼저 닿는 쪽에 맞춤)
    //   name*  이름 글자 위치    draft* 카드 고르기 화면(큰 카드)에서의 값
    //   costInset 에너지 방울이 모서리에서 들어온 거리
    // 지금 카드 그림(가로 200 기준 세로 약 273): 위쪽 창 y -118~40, 아래 이름 띠 y 60~112,
    // 왼쪽 위 움푹한 자리 가운데가 모서리에서 (31, 30) → 에너지 방울이 그 자리에 들어간다.
    card_frame: {
      iconY: -39, iconWidth: 140, iconHeight: 140, nameY: 86,
      draftIconY: -64, draftIconWidth: 130, draftIconHeight: 104, draftNameY: 6, draftStatsY: 30, draftDescY: 86,
      costInset: 30,
    },
    // 잠긴 카드: 사슬이 양옆으로 삐져나와 그림이 더 넓다.
    //   width  카드 폭의 몇 배로 그릴지 (그림 폭 ÷ 카드 몸통 폭). 몸통이 일반 카드와 같은 크기가 된다.
    //   y      위아래 위치 (가로 200 카드 기준 픽셀)    labelY "7번째·8번째" 글자 높이 (아래 띠 가운데)
    card_locked: { width: 1.095, y: 0, labelY: 86 },

    // ---- 승리 상자 (픽셀, 상자 중심 기준) ----
    chest_closed: { width: 230, y: 0 },
    chest_open: { width: 230, y: 0 },
  };

  // units.js 에 있는데 표에 없는 유닛은 기본값으로 채운다
  Object.values(UNITS).forEach((def) => {
    if (!PLACEMENT[def.art]) PLACEMENT[def.art] = { ...UNIT_DEFAULT };
  });

  function placement(key) {
    const p = PLACEMENT[key];
    if (!p) console.warn(`[art] 배치표에 '${key}' 가 없습니다 (art.js PLACEMENT)`);
    return p || { width: 64, y: 0 };
  }

  // 배치표대로 크기와 위아래 위치를 맞춘다.
  //   unit    숫자에 곱할 단위 (유닛은 radius, 탑·발사체는 1)
  //   originY 기준점의 y (컨테이너 안 유닛은 0, 탑은 탑 중심 y)
  function place(image, key, unit = 1, originY = 0) {
    const p = placement(key);
    fitWidth(image, p.width * unit);
    image.y = originY + (p.y || 0) * unit;
    return image;
  }

  // 키 → { w, h, draw(g, w, h) } : 그림이 없을 때 쓸 도형
  const fallbacks = {};

  function register(key, w, h, draw) {
    fallbacks[key] = { w, h, draw };
  }

  // ---------- 공통 도형 그리기 ----------
  const OUTLINE = 0x1d1f33;

  function shade(color, amount) {
    // amount < 0 이면 어둡게, > 0 이면 밝게
    const c = Phaser.Display.Color.IntegerToColor(color);
    const f = (v) => Math.max(0, Math.min(255, Math.round(amount < 0 ? v * (1 + amount) : v + (255 - v) * amount)));
    return Phaser.Display.Color.GetColor(f(c.red), f(c.green), f(c.blue));
  }

  function drawEyes(g, cx, cy, gap, r) {
    g.fillStyle(0xffffff, 1);
    g.fillCircle(cx - gap, cy, r);
    g.fillCircle(cx + gap, cy, r);
    g.fillStyle(OUTLINE, 1);
    g.fillCircle(cx - gap + 2, cy + 2, r * 0.5);
    g.fillCircle(cx + gap + 2, cy + 2, r * 0.5);
  }

  function drawUnitShape(g, shape, color) {
    g.lineStyle(8, OUTLINE, 1);
    g.fillStyle(color, 1);
    let eyeY = 56;
    switch (shape) {
      case 'triangle': {
        const pts = [{ x: 64, y: 8 }, { x: 120, y: 116 }, { x: 8, y: 116 }];
        g.fillPoints(pts, true);
        g.strokePoints(pts, true);
        // 아랫부분 그림자
        g.fillStyle(shade(color, -0.25), 1);
        g.fillTriangle(30, 104, 98, 104, 110, 112);
        eyeY = 78;
        break;
      }
      case 'square':
        g.fillRoundedRect(10, 10, 108, 108, 22);
        g.strokeRoundedRect(10, 10, 108, 108, 22);
        g.fillStyle(shade(color, -0.25), 1);
        g.fillRoundedRect(18, 92, 92, 18, 8);
        // 화난 눈썹 (튼튼한 느낌)
        g.lineStyle(7, OUTLINE, 1);
        g.lineBetween(32, 38, 56, 46);
        g.lineBetween(96, 38, 72, 46);
        eyeY = 60;
        break;
      case 'diamond': {
        const pts = [{ x: 64, y: 6 }, { x: 122, y: 64 }, { x: 64, y: 122 }, { x: 6, y: 64 }];
        g.fillPoints(pts, true);
        g.strokePoints(pts, true);
        eyeY = 60;
        break;
      }
      case 'wings': {
        // 날개 달린 몸 (하늘 유닛)
        const wing = shade(color, 0.45);
        g.fillStyle(wing, 1);
        const left = [{ x: 44, y: 58 }, { x: 4, y: 28 }, { x: 10, y: 60 }, { x: 2, y: 84 }, { x: 46, y: 78 }];
        const right = left.map((p) => ({ x: 128 - p.x, y: p.y }));
        g.fillPoints(left, true);
        g.strokePoints(left, true);
        g.fillPoints(right, true);
        g.strokePoints(right, true);
        g.fillStyle(color, 1);
        g.fillCircle(64, 66, 40);
        g.strokeCircle(64, 66, 40);
        eyeY = 62;
        break;
      }
      default: // circle
        g.fillCircle(64, 64, 54);
        g.strokeCircle(64, 64, 54);
        g.fillStyle(shade(color, 0.35), 1);
        g.fillCircle(46, 38, 12); // 반짝임
        eyeY = 62;
    }
    drawEyes(g, 64, eyeY, 18, 11);
    // 입
    g.lineStyle(5, OUTLINE, 1);
    g.beginPath();
    g.arc(64, eyeY + 18, 9, 0.15 * Math.PI, 0.85 * Math.PI);
    g.strokePath();
  }

  function drawTower(g, color) {
    const dark = shade(color, -0.35);
    // 몸통
    g.fillStyle(dark, 1);
    g.fillRoundedRect(18, 70, 124, 104, 10);
    g.fillStyle(color, 1);
    g.fillRoundedRect(24, 64, 112, 100, 10);
    // 성가퀴
    for (let i = 0; i < 4; i++) {
      g.fillStyle(color, 1);
      g.fillRect(24 + i * 30, 40, 22, 30);
      g.lineStyle(5, OUTLINE, 1);
      g.strokeRect(24 + i * 30, 40, 22, 30);
    }
    g.lineStyle(6, OUTLINE, 1);
    g.strokeRoundedRect(24, 64, 112, 100, 10);
    // 벽돌 무늬
    g.lineStyle(3, dark, 0.8);
    g.lineBetween(30, 96, 130, 96);
    g.lineBetween(30, 128, 130, 128);
    g.lineBetween(60, 64, 60, 96);
    g.lineBetween(100, 96, 100, 128);
    // 문
    g.fillStyle(OUTLINE, 1);
    g.fillRoundedRect(62, 120, 36, 44, { tl: 18, tr: 18, bl: 0, br: 0 });
    // 깃발
    g.lineStyle(5, OUTLINE, 1);
    g.lineBetween(80, 40, 80, 4);
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(82, 4, 112, 13, 82, 22);
    g.lineStyle(3, OUTLINE, 1);
    g.strokeTriangle(82, 4, 112, 13, 82, 22);
  }

  // ---------- 등록: 배경 ----------
  register('arena_bg', 720, 915, (g, w, h) => {
    const riverY = CONFIG.LAYOUT.RIVER_Y - CONFIG.LAYOUT.ARENA_TOP;
    const half = CONFIG.LAYOUT.RIVER_HALF;
    // 잔디 줄무늬
    for (let y = 0; y < h; y += 60) {
      g.fillStyle((y / 60) % 2 ? 0x67b947 : 0x72c451, 1);
      g.fillRect(0, y, w, 60);
    }
    // 진영 색 살짝
    g.fillStyle(CONFIG.COLORS.enemy, 0.06);
    g.fillRect(0, 0, w, riverY - half);
    g.fillStyle(CONFIG.COLORS.player, 0.06);
    g.fillRect(0, riverY + half, w, h - riverY - half);
    // 강
    g.fillStyle(0x3b8fd6, 1);
    g.fillRect(0, riverY - half, w, half * 2);
    g.fillStyle(0x7cc4f2, 0.7);
    for (let x = 10; x < w; x += 70) {
      g.fillRoundedRect(x, riverY - 4, 34, 6, 3);
    }
    // 징검다리 돌
    g.fillStyle(0xd6cfc0, 1);
    for (let x = 40; x < w; x += 110) {
      g.fillEllipse(x, riverY, 34, 22);
    }
    // 가장자리
    g.lineStyle(10, 0x3e7d2c, 1);
    g.strokeRect(5, 5, w - 10, h - 10);
  });

  // ---------- 등록: 탑 ----------
  register('tower_player', 160, 180, (g) => drawTower(g, CONFIG.COLORS.player));
  register('tower_enemy', 160, 180, (g) => drawTower(g, CONFIG.COLORS.enemy));
  // RR-13 병사가 서는 탑 (그림이 없을 때만 도형)
  register('tower_main_player', 160, 180, (g) => drawTower(g, CONFIG.COLORS.player));
  register('tower_main_enemy', 160, 180, (g) => drawTower(g, CONFIG.COLORS.enemy));
  register('tower_wing_player', 160, 180, (g) => drawTower(g, CONFIG.COLORS.player));
  register('tower_wing_enemy', 160, 180, (g) => drawTower(g, CONFIG.COLORS.enemy));
  register('tower_soldier', 60, 100, (g) => {
    g.fillStyle(0x8a8f9e, 1);
    g.fillRoundedRect(14, 34, 32, 50, 8);
    g.fillStyle(0xf2c9a0, 1);
    g.fillCircle(30, 26, 14);
    g.fillStyle(0xb8bfcc, 1);
    g.fillEllipse(30, 16, 34, 16);
    g.lineStyle(4, OUTLINE, 1);
    g.strokeRoundedRect(14, 34, 32, 50, 8);
    g.strokeCircle(30, 26, 14);
  });
  register('tower_rubble', 160, 100, (g) => {
    const stones = [[30, 70, 26], [70, 60, 32], [110, 72, 24], [52, 40, 20], [92, 36, 22], [130, 50, 16]];
    stones.forEach(([x, y, r]) => {
      g.fillStyle(0x8a8a96, 1);
      g.fillCircle(x, y, r);
      g.lineStyle(4, OUTLINE, 1);
      g.strokeCircle(x, y, r);
    });
  });

  // ---------- 등록: 유닛 (units.js 에 있는 모든 유닛) ----------
  Object.values(UNITS).forEach((def) => {
    register(def.art, 128, 128, (g) => drawUnitShape(g, def.shape || 'circle', def.color || 0xcccccc));
  });

  // 유닛 발밑 팀 표시 고리
  ['player', 'enemy'].forEach((team) => {
    register('unit_base_' + team, 128, 64, (g) => {
      const c = CONFIG.COLORS[team];
      g.fillStyle(c, 0.35);
      g.fillEllipse(64, 32, 122, 58);
      g.lineStyle(7, c, 1);
      g.strokeEllipse(64, 32, 116, 52);
    });
  });

  // ---------- 등록: 주문 효과 (RR-14, 그림이 없을 때만 도형) ----------
  register('spell_arrows_fx', 14, 72, (g) => {
    g.lineStyle(4, 0x7a4a22, 1);
    g.lineBetween(7, 2, 7, 58);
    g.fillStyle(0xc9d3e0, 1);
    g.fillTriangle(1, 56, 13, 56, 7, 71);
  });
  register('spell_meteor_fx', 80, 100, (g) => {
    g.fillStyle(0xff7b29, 0.8);
    g.fillTriangle(4, 4, 70, 50, 30, 80);
    g.fillStyle(0x8a6a50, 1);
    g.fillCircle(52, 72, 22);
    g.lineStyle(4, OUTLINE, 1);
    g.strokeCircle(52, 72, 22);
  });
  register('spell_whirl_fx', 128, 128, (g) => {
    for (let i = 0; i < 4; i++) {
      g.lineStyle(10 - i * 2, 0x5fd3e6, 0.9 - i * 0.15);
      g.beginPath();
      g.arc(64, 64, 58 - i * 13, i * 0.8, i * 0.8 + Math.PI * 1.4, false);
      g.strokePath();
    }
  });

  // ---------- 등록: 발사체 ----------
  register('proj_arrow', 48, 12, (g) => {
    g.lineStyle(4, 0x7a4a22, 1);
    g.lineBetween(4, 6, 38, 6);
    g.fillStyle(0xdddddd, 1);
    g.fillTriangle(36, 0, 48, 6, 36, 12);
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(0, 1, 10, 6, 0, 11);
  });
  register('proj_fireball', 32, 32, (g) => {
    g.fillStyle(0xff4a2e, 1);
    g.fillCircle(16, 16, 15);
    g.fillStyle(0xffa53b, 1);
    g.fillCircle(16, 16, 10);
    g.fillStyle(0xffe066, 1);
    g.fillCircle(14, 14, 5);
  });
  // 트로피·골드 아이콘 (그림 icon_trophy / icon_gold 가 없을 때만)
  register('icon_trophy', 64, 64, (g) => {
    g.fillStyle(0xffc93c, 1);
    g.fillRoundedRect(18, 8, 28, 26, 8);
    g.fillRect(28, 34, 8, 12);
    g.fillRoundedRect(18, 46, 28, 10, 3);
    g.lineStyle(5, 0xffc93c, 1);
    g.strokeCircle(16, 20, 8);
    g.strokeCircle(48, 20, 8);
  });
  register('icon_gold', 64, 64, (g) => {
    g.fillStyle(0x8a5a12, 1);
    g.fillCircle(32, 32, 28);
    g.fillStyle(0xffc93c, 1);
    g.fillCircle(32, 32, 23);
    g.fillStyle(0xfff3b0, 1);
    g.fillCircle(24, 24, 6);
  });
  // 치유사의 빛 구슬 (초록·금빛)
  register('proj_heal', 28, 28, (g) => {
    g.fillStyle(0x3f9e3a, 1);
    g.fillCircle(14, 14, 13);
    g.fillStyle(0x9cf27a, 1);
    g.fillCircle(14, 14, 9);
    g.fillStyle(0xfff3a8, 1);
    g.fillCircle(12, 12, 4);
  });
  // 서리 마법사의 얼음 조각 (오른쪽을 향함)
  register('proj_frost', 48, 14, (g) => {
    g.fillStyle(0xd8f1ff, 0.5);
    g.fillRect(0, 5, 16, 4);
    g.fillStyle(OUTLINE, 1);
    g.fillTriangle(10, 0, 48, 7, 10, 14);
    g.fillStyle(0x9ad8ff, 1);
    g.fillTriangle(13, 2, 44, 7, 13, 12);
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(16, 4, 34, 7, 16, 8);
  });
  register('proj_ball', 24, 24, (g) => {
    g.fillStyle(OUTLINE, 1);
    g.fillCircle(12, 12, 11);
    g.fillStyle(0xffd34d, 1);
    g.fillCircle(12, 12, 7);
  });

  // ---------- 등록: 카드 ----------
  register('card_frame', 200, 272, (g, w, h) => {
    g.fillStyle(0x1b2140, 1);
    g.fillRoundedRect(0, 0, w, h, 22);
    g.fillStyle(0x3a4682, 1);
    g.fillRoundedRect(8, 8, w - 16, h - 16, 16);
    g.fillStyle(0x52609f, 1);
    g.fillRoundedRect(16, 16, w - 32, h * 0.58, 12);
    g.lineStyle(6, 0xe6e9ff, 1);
    g.strokeRoundedRect(3, 3, w - 6, h - 6, 20);
  });
  register('card_locked', 200, 272, (g, w, h) => {
    g.fillStyle(0x1a1c24, 1);
    g.fillRoundedRect(0, 0, w, h, 22);
    g.fillStyle(0x2c2f3b, 1);
    g.fillRoundedRect(8, 8, w - 16, h - 16, 16);
    g.lineStyle(5, 0x5a5f72, 1);
    g.strokeRoundedRect(3, 3, w - 6, h - 6, 20);
    // 자물쇠
    g.lineStyle(14, 0x9aa0b4, 1);
    g.beginPath();
    g.arc(100, 118, 30, Math.PI, 0);
    g.strokePath();
    g.lineBetween(70, 118, 70, 134);
    g.lineBetween(130, 118, 130, 134);
    g.fillStyle(0xc9a227, 1);
    g.fillRoundedRect(56, 128, 88, 70, 12);
    g.lineStyle(5, OUTLINE, 1);
    g.strokeRoundedRect(56, 128, 88, 70, 12);
    g.fillStyle(OUTLINE, 1);
    g.fillCircle(100, 156, 9);
    g.fillRect(96, 158, 8, 20);
  });

  // 승리 상자 (그림이 생기기 전까지 쓰는 도형). 닫힌 것 / 뚜껑이 열린 것. 크기를 같게 그려 바꿔 끼워도 자리가 같다
  const chestBody = (g, w, h) => {
    const top = h * 0.45;
    g.fillStyle(OUTLINE, 1);
    g.fillRoundedRect(10, top, w - 20, h - top - 4, 16);
    g.fillStyle(0x9a5a2a, 1);
    g.fillRoundedRect(16, top + 6, w - 32, h - top - 16, 12);
    g.fillStyle(0xb8733a, 1);
    g.fillRect(16, top + 6, w - 32, 22);
    // 금 띠 두 줄 + 자물쇠
    g.fillStyle(0xffc93c, 1);
    g.fillRect(44, top + 6, 20, h - top - 16);
    g.fillRect(w - 64, top + 6, 20, h - top - 16);
    g.fillRoundedRect(w / 2 - 22, top + 4, 44, 50, 10);
    g.lineStyle(4, OUTLINE, 1);
    g.strokeRoundedRect(w / 2 - 22, top + 4, 44, 50, 10);
    g.fillStyle(OUTLINE, 1);
    g.fillCircle(w / 2, top + 26, 6);
  };
  register('chest_closed', 220, 190, (g, w, h) => {
    chestBody(g, w, h);
    // 둥근 뚜껑
    const top = h * 0.45;
    g.fillStyle(OUTLINE, 1);
    g.fillRoundedRect(6, top - 64, w - 12, 74, { tl: 46, tr: 46, bl: 8, br: 8 });
    g.fillStyle(0xc07a3e, 1);
    g.fillRoundedRect(12, top - 58, w - 24, 62, { tl: 40, tr: 40, bl: 6, br: 6 });
    g.fillStyle(0xffffff, 0.18);
    g.fillRoundedRect(30, top - 50, w - 60, 14, 7);
    g.fillStyle(0xffc93c, 1);
    g.fillRect(44, top - 58, 20, 62);
    g.fillRect(w - 64, top - 58, 20, 62);
    chestBody(g, w, h); // 몸통의 자물쇠가 뚜껑 위에 오게 한 번 더
  });
  register('chest_open', 220, 190, (g, w, h) => {
    const top = h * 0.45;
    // 뒤로 젖힌 뚜껑 (안쪽이 보임)
    g.fillStyle(OUTLINE, 1);
    g.fillRoundedRect(14, 4, w - 28, top - 4, 14);
    g.fillStyle(0x5e3416, 1);
    g.fillRoundedRect(20, 10, w - 40, top - 16, 10);
    g.fillStyle(0xffc93c, 1);
    g.fillRect(48, 10, 18, top - 16);
    g.fillRect(w - 66, 10, 18, top - 16);
    // 안에서 빛나는 금화
    g.fillStyle(0xffe066, 1);
    g.fillEllipse(w / 2, top + 4, w - 50, 34);
    g.fillStyle(0xfff3b0, 1);
    g.fillEllipse(w / 2, top, w - 110, 16);
    chestBody(g, w, h);
  });

  // ---------- 등록: 효과 ----------
  register('fx_spark', 16, 16, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillCircle(8, 8, 8);
  });
  register('fx_ring', 128, 128, (g) => {
    g.lineStyle(8, 0xffffff, 1);
    g.strokeCircle(64, 64, 58);
  });

  // 유닛이 소환될 때 내려오는 빛기둥 (위로 갈수록 옅어짐)
  register('fx_beam', 32, 128, (g, w, h) => {
    for (let i = 0; i < 16; i++) {
      g.fillStyle(0xffffff, 0.06 + (i / 15) * 0.5);
      g.fillRect(4, (i * h) / 16, w - 8, h / 16 + 1);
    }
    g.fillStyle(0xffffff, 0.35);
    g.fillRect(12, 0, 8, h);
  });
  // 부드러운 빛 덩어리 (쓰러진 유닛의 빛, 합체 번쩍)
  // 발밑 그림자 (가운데가 진하고 가장자리로 옅어지는 납작한 타원). 유닛·탑 밑에 깐다 (RR-10 단계 C, 코드로 입체감)
  register('fx_shadow', 96, 48, (g) => {
    for (let i = 10; i >= 1; i--) {
      g.fillStyle(0x000000, 0.06 + (10 - i) * 0.018);
      g.fillEllipse(48, 24, i * 9.4, i * 4.6);
    }
  });
  register('fx_glow', 64, 64, (g) => {
    for (let i = 8; i >= 1; i--) {
      g.fillStyle(0xffffff, 0.1 + (8 - i) * 0.03);
      g.fillCircle(32, 32, i * 4);
    }
  });

  // ---------- 불러오기 ----------
  const failed = new Set();

  // 그림 파일 없이 도형으로 대신 그린 키인지 (예: 배경 그림이 없으면 전장의 다리를 코드로 그린다)
  const shaped = new Set();
  function isShape(key) {
    return shaped.has(key);
  }

  function preload(scene) {
    scene.load.on('loaderror', (file) => {
      if (fallbacks[file.key]) failed.add(file.key);
    });
    Object.keys(fallbacks).forEach((key) => {
      if (SHAPE_ONLY.includes(key)) return; // 도형만 쓰는 키는 불러오지 않는다
      scene.load.image(key, IMAGE_DIR + key + IMAGE_EXT);
    });
    // 배경처럼 도형 대신 다른 그림을 쓰는 키: 그림이 생긴 것만 (NOT_YET 에서 빠진 것) 불러온다
    ['arena_bg_2', 'arena_bg_3'].forEach((key) => {
      if (!NOT_YET.includes(key)) scene.load.image(key, IMAGE_DIR + key + IMAGE_EXT);
    });
  }

  // 불러오지 못한 키는 도형으로 그려서 같은 키로 등록하고, 콘솔에 경고를 남긴다.
  // (SHAPE_ONLY 의 키는 일부러 도형을 쓰는 것이라 경고하지 않는다)
  function createFallbacks(scene) {
    const replaced = [];
    Object.entries(fallbacks).forEach(([key, fb]) => {
      if (scene.textures.exists(key)) return; // 그림 파일을 잘 불러옴
      const g = scene.make.graphics({ x: 0, y: 0, add: false });
      fb.draw(g, fb.w, fb.h);
      g.generateTexture(key, fb.w, fb.h);
      g.destroy();
      replaced.push(key);
      shaped.add(key);
      if (SHAPE_ONLY.includes(key)) return;
      const why = failed.has(key) ? '불러오지 못해' : '찾지 못해';
      console.warn(`[art] '${key}' 이미지를 ${why} 도형으로 대체했습니다 → ${IMAGE_DIR}${key}${IMAGE_EXT}`);
    });
    const loaded = Object.keys(fallbacks).length - replaced.length;
    const shapes = replaced.filter((k) => SHAPE_ONLY.includes(k)).length;
    console.info(`[art] 그림 파일 ${loaded}개 사용, 도형 대체 ${replaced.length - shapes}개, 일부러 도형 사용 ${shapes}개`);
  }

  // 그림 크기와 상관없이 원하는 크기(가로 기준)로 맞춘다. 비율은 유지.
  function fitWidth(image, width) {
    const src = image.texture.getSourceImage();
    const s = width / src.width;
    image.setScale(s);
    return image;
  }

  function fitHeight(image, height) {
    const src = image.texture.getSourceImage();
    image.setScale(height / src.height);
    return image;
  }

  // 아레나 n 의 배경 키. 그림(arena_bg_2, arena_bg_3)이 없으면 아레나 1 그림(arena_bg)
  function arenaBg(scene, n) {
    const key = n > 1 ? `arena_bg_${n}` : 'arena_bg';
    return scene.textures.exists(key) ? key : 'arena_bg';
  }

  // ==================================================================
  // 카드 얼굴 자르기표: 전투 아래 칸의 카드·위 칸의 상대 덱은 유닛 그림에서 얼굴·상반신 네모만 잘라 크게 보여 준다.
  //   cx  네모 가운데의 가로 위치 (그림 폭의 비율, 0 왼쪽 ~ 1 오른쪽)
  //   y   네모 위 끝 (그림 높이의 비율)
  //   s   네모 한 변 (그림 높이의 비율)
  // 새 유닛 그림을 넣으면 여기에 한 줄 더한다 (없으면 DEFAULT_FACE: 가운데 위쪽 절반쯤).
  // ==================================================================
  const FACE = {
    unit_swordsman: { cx: 0.55, y: 0.03, s: 0.50 },
    unit_archer: { cx: 0.45, y: 0.04, s: 0.50 },
    unit_giant: { cx: 0.50, y: 0.03, s: 0.66 },
    unit_mage: { cx: 0.52, y: 0.03, s: 0.52 },
    unit_scout: { cx: 0.56, y: 0.03, s: 0.50 },
    unit_griffon: { cx: 0.62, y: 0.03, s: 0.66 },
    unit_shield: { cx: 0.33, y: 0.02, s: 0.50 },
    unit_healer: { cx: 0.47, y: 0.03, s: 0.52 },
    unit_frost: { cx: 0.62, y: 0.03, s: 0.50 },
    unit_charger: { cx: 0.62, y: 0.03, s: 0.55 },
    unit_kite: { cx: 0.43, y: 0.12, s: 0.52 },
    unit_turtle: { cx: 0.36, y: 0.30, s: 0.55 },
    unit_turtle_baby: { cx: 0.33, y: 0.30, s: 0.58 },
    // 주문 카드 그림은 정사각형에 가까워서 거의 통째로
    spell_arrows_card: { cx: 0.5, y: 0.0, s: 1.0 },
    spell_meteor_card: { cx: 0.5, y: 0.0, s: 1.0 },
    spell_whirl_card: { cx: 0.5, y: 0.06, s: 0.86 },
  };
  const DEFAULT_FACE = { cx: 0.5, y: 0.03, s: 0.55 };
  const faceOf = (unitKey) => FACE[(UNITS[unitKey] || {}).art] || DEFAULT_FACE;

  // 이미지에 얼굴 네모 자르기를 건다. 잘라 낸 네모(그림 픽셀)는 img._faceRect
  function faceCrop(img, unitKey) {
    const f = faceOf(unitKey);
    const W = img.frame.realWidth;
    const H = img.frame.realHeight;
    const side = Math.min(f.s * H, W, H);
    const x = Phaser.Math.Clamp(f.cx * W - side / 2, 0, W - side);
    const y = Phaser.Math.Clamp(f.y * H, 0, H - side);
    img.setCrop(x, y, side, side);
    img._faceRect = { x, y, w: side, h: side };
    return img;
  }
  // 잘라 낸 네모 한 변이 그림 높이의 몇 배인지 (크기 맞출 때)
  const faceSide = (img, unitKey) => img._faceRect ? img._faceRect.h / img.frame.realHeight : faceOf(unitKey).s;

  return { preload, createFallbacks, fitWidth, fitHeight, place, placement, arenaBg, isShape, faceCrop, faceSide, keys: () => Object.keys(fallbacks) };
})();
