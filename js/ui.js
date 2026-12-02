// 여러 화면에서 같이 쓰는 UI 조각: 카드 모양, 버튼, 화면 전환.

// 화면 전환: 지금 화면을 어둡게 닫고(0.17초) 다음 화면으로. stop = 같이 끝낼 화면들 (예: 결과 화면 뒤의 전투)
function goScene(scene, key, data, stop = []) {
  if (scene._leaving) return; // 두 번 눌러도 한 번만
  scene._leaving = true;
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    stop.forEach((k) => { if (k !== scene.scene.key) scene.scene.stop(k); });
    scene.scene.start(key, data);
  };
  const cam = scene.cameras && scene.cameras.main;
  if (!cam) { go(); return; }
  cam.fadeOut(170, 11, 14, 26);
  cam.once('camerafadeoutcomplete', go);
  setTimeout(go, 500); // 혹시 화면 효과가 안 끝나도 넘어가게
}

// ---------------- 공용 그리기 (RR-12: 창·판 모양을 한 곳에서) ----------------
// 창(패널): 아래 그림자 → 남색 테두리 → 두 톤 바탕(위가 조금 밝음) → 안쪽 가는 금색 줄 → 네 모서리 금색 마름모.
//   g = graphics, (x, y) 왼쪽 위, w·h 크기. opts: fill 바탕색, edge 바깥 테두리색, gold 안쪽 줄 색(null 이면 없음), r 둥근 정도, shadow 그림자
const UI_STYLE = { r: 30, fill: 0x1d2140, edge: 0x1d1f33, line: 0x3b4270, gold: 0xffd23f, goldAlpha: 0.55, shadow: 0.35 };
function shade(col, k) {
  const c = Phaser.Display.Color.IntegerToColor(col);
  const f = (v) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  return Phaser.Display.Color.GetColor(f(c.red), f(c.green), f(c.blue));
}
function drawPanel(g, x, y, w, h, opts = {}) {
  const o = { ...UI_STYLE, ...opts };
  const r = o.r;
  if (o.shadow) {
    g.fillStyle(0x000000, o.shadow);
    g.fillRoundedRect(x + 4, y + 10, w, h, r);
  }
  g.fillStyle(o.edge, 1);
  g.fillRoundedRect(x - 5, y - 5, w + 10, h + 10, r + 4);
  g.fillStyle(o.fill, 1);
  g.fillRoundedRect(x, y, w, h, r);
  // 위쪽 절반을 조금 밝게 (빛을 받는 느낌)
  g.fillStyle(shade(o.fill, 0.07), 1);
  g.fillRoundedRect(x, y, w, Math.min(h * 0.45, 220), { tl: r, tr: r, bl: 0, br: 0 });
  g.lineStyle(3, o.line, 1);
  g.strokeRoundedRect(x, y, w, h, r);
  if (o.gold !== null) {
    const ins = 9;
    g.lineStyle(2, o.gold, o.goldAlpha);
    g.strokeRoundedRect(x + ins, y + ins, w - ins * 2, h - ins * 2, Math.max(6, r - ins));
    // 모서리 마름모
    g.fillStyle(o.gold, 0.9);
    const d = 7;
    for (const [cx, cy] of [[x + ins + 12, y + ins + 12], [x + w - ins - 12, y + ins + 12], [x + ins + 12, y + h - ins - 12], [x + w - ins - 12, y + h - ins - 12]]) {
      g.fillPoints([{ x: cx, y: cy - d }, { x: cx + d, y: cy }, { x: cx, y: cy + d }, { x: cx - d, y: cy }], true);
    }
  }
  return g;
}

// ---------------- 살아 있는 배경 (RR-12): 천천히 흐르는 구름 · 강물 반짝임 ----------------
// 연출만: 트윈(시간)으로 움직이고 무작위를 쓰지 않는다 (전투 판정·고정 씨앗과 상관없음).
// 구름 한 덩이 (흰 동그라미 겹치기). 돌려주는 것은 graphics (x 를 트윈으로 옮긴다)
function cloudPuff(scene, s = 1, alpha = 0.8) {
  const g = scene.add.graphics();
  g.fillStyle(0xffffff, alpha);
  [[-34, 6, 26], [0, -4, 34], [34, 6, 26], [62, 12, 18], [-60, 12, 16]].forEach(([dx, dy, r]) => g.fillCircle(dx * s, dy * s, r * s));
  g.fillStyle(0xd6e9fb, alpha);
  g.fillRect(-70 * s, 12 * s, 140 * s, 10 * s);
  return g;
}
// 구름 n 개를 x0~x1 사이로 천천히 흘려보낸다 (끝에서 다시 처음으로). ys = 높이들, speed = 초당 픽셀
function driftClouds(scene, { x0, x1, ys, scales, speed = 12, alpha = 0.75, depth = 0, parent = null }) {
  const out = [];
  ys.forEach((y, i) => {
    const s = scales[i % scales.length];
    const c = cloudPuff(scene, s, alpha).setDepth(depth);
    const span = x1 - x0;
    const start = x0 + ((i * 0.37) % 1) * span;     // 정해진 자리에서 시작 (무작위 아님)
    c.setPosition(start, y);
    if (parent) parent.add(c);
    const run = (from) => {
      c.x = from;
      scene.tweens.add({ targets: c, x: x1, duration: ((x1 - from) / speed) * 1000, ease: 'Linear', onComplete: () => run(x0) });
    };
    run(start);
    out.push(c);
  });
  return out;
}
// 강물 반짝임: 정해진 자리의 작은 빛이 차례로 깜빡인다
function riverSparkles(scene, { xs, y, depth = 0, parent = null, spread = 10 }) {
  xs.forEach((x, i) => {
    const sp = scene.add.image(x, y + ((i * 7) % (spread * 2)) - spread, 'fx_spark').setTint(0xffffff).setAlpha(0).setScale(0.7).setDepth(depth);
    sp.setBlendMode(Phaser.BlendModes.ADD);
    if (parent) parent.add(sp);
    scene.tweens.add({ targets: sp, alpha: { from: 0, to: 0.9 }, scale: { from: 0.4, to: 0.9 }, duration: 520, yoyo: true, repeat: -1, delay: (i * 430) % 2600, repeatDelay: 1400 + (i % 3) * 600 });
  });
}

// 묻는 창 (예: "정말 나갈까요?"). cancelLabel 이 없으면 확인 버튼 하나만.
function confirmBox(scene, { title, sub = '', okLabel = '확인', cancelLabel = '취소', okColor = 0xe0524d, onOk, onCancel }) {
  const { WIDTH, HEIGHT } = CONFIG;
  const depth = 6500;
  const y = HEIGHT / 2;
  const c = scene.add.container(0, 0).setDepth(depth);
  const dim = scene.add.rectangle(0, SCREEN.TOP, WIDTH, SCREEN.H, 0x0b0e1a, 0.72).setOrigin(0).setInteractive();
  const g = scene.add.graphics();
  drawPanel(g, 70, y - 190, WIDTH - 140, 360);
  const t1 = scene.add.text(WIDTH / 2, y - 120, title, {
    fontFamily: CONFIG.FONT, fontSize: '42px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 8, align: 'center',
  }).setOrigin(0.5);
  const t2 = scene.add.text(WIDTH / 2, y - 40, sub, {
    fontFamily: CONFIG.FONT, fontSize: '26px', color: '#c9cfe8', align: 'center', wordWrap: { width: WIDTH - 200 }, lineSpacing: 6,
  }).setOrigin(0.5);
  c.add([dim, g, t1, t2]);
  let closed = false;
  const box = {
    close() { if (!closed) { closed = true; c.destroy(); } },
    get open() { return !closed; },
  };
  const ok = createButton(scene, cancelLabel ? WIDTH / 2 + 115 : WIDTH / 2, y + 95, cancelLabel ? 210 : 280, 88, okLabel, () => { box.close(); if (onOk) onOk(); }, okColor);
  c.add(ok);
  if (cancelLabel) {
    c.add(createButton(scene, WIDTH / 2 - 115, y + 95, 210, 88, cancelLabel, () => { box.close(); if (onCancel) onCancel(); }, 0x2fbf71));
  }
  c.setScale(0.9);
  c.setAlpha(0);
  scene.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 160, ease: 'Back.easeOut' });
  return box;
}

// 직접 그린 톱니 단추 (설정). r = 톱니 바깥 반지름. 누르는 곳은 둘레 원(반지름 r+14)
function gearButton(scene, x, y, r = 30) {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  g.fillStyle(0x0b0e1a, 0.9);
  g.fillCircle(0, 0, r + 12);
  g.lineStyle(3, 0x3b4270, 1);
  g.strokeCircle(0, 0, r + 12);
  // 톱니 8개: 바깥 원 + 사각 이빨, 가운데 구멍
  const teeth = 8;
  const pts = [];
  for (let i = 0; i < teeth * 2; i++) {
    const a0 = (i / (teeth * 2)) * Math.PI * 2;
    const a1 = ((i + 1) / (teeth * 2)) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * 0.74;
    pts.push(new Phaser.Geom.Point(Math.cos(a0) * rr, Math.sin(a0) * rr), new Phaser.Geom.Point(Math.cos(a1) * rr, Math.sin(a1) * rr));
  }
  g.fillStyle(0x1d1f33, 1);
  g.fillPoints(pts.map((p) => new Phaser.Geom.Point(p.x * 1.12, p.y * 1.12)), true);
  g.fillStyle(0xc9cfe8, 1);
  g.fillPoints(pts, true);
  g.fillStyle(0x0b0e1a, 1);
  g.fillCircle(0, 0, r * 0.34);
  g.lineStyle(3, 0x8a93b8, 1);
  g.strokeCircle(0, 0, r * 0.34);
  const hit = scene.add.circle(0, 0, r + 14, 0x000000, 0).setInteractive({ useHandCursor: true });
  c.add([g, hit]);
  c.hit = hit; // 누름은 c.hit.on('pointerup', …)
  return c;
}

// 화면 아래쪽에 잠깐 뜨는 안내 글
function quickToast(scene, msg, y = SCREEN.SAFE_BOTTOM - 150) {
  if (scene._quickToast) scene._quickToast.destroy();
  const t = scene.add.text(CONFIG.WIDTH / 2, y, msg, {
    fontFamily: CONFIG.FONT, fontSize: '28px', fontStyle: 'bold', color: '#ffffff', backgroundColor: '#1d2140ee',
    padding: { x: 22, y: 12 }, align: 'center',
  }).setOrigin(0.5).setDepth(7000);
  scene._quickToast = t;
  scene.tweens.add({ targets: t, alpha: 0, delay: 1700, duration: 300, onComplete: () => t.destroy() });
  return t;
}

// 새 화면이 열릴 때: 어둠에서 밝아지기
function fadeInScene(scene, ms = 230) {
  scene._leaving = false;
  scene.cameras.main.fadeIn(ms, 11, 14, 26);
}

// 카드 하나를 그린다. w = 카드 가로 크기. showStats = 체력·공격·설명까지 보여줄지.
function createCardView(scene, x, y, key, w, showStats = false) {
  const def = UNITS[key];
  const c = scene.add.container(x, y);
  const frame = ART.fitWidth(scene.add.image(0, 0, 'card_frame'), w);
  const h = frame.displayHeight;
  const k = w / 200; // 기준 크기(200) 대비 배율
  const L = ART.placement('card_frame'); // 카드 안 배치 (art.js 그림 배치표)

  // 유닛 그림은 창 안의 상자(가로 × 세로)에 비율을 지키며 들어가게: 세로로 긴 궁수도, 가로로 넓은 골렘도 창을 넘지 않는다
  const icon = scene.add.image(0, (showStats ? L.draftIconY : L.iconY) * k, def.art);
  const boxW = (showStats ? L.draftIconWidth : L.iconWidth) * k;
  const boxH = (showStats ? L.draftIconHeight : L.iconHeight) * k;
  icon.setScale(Math.min(boxW / icon.width, boxH / icon.height));
  const name = scene.add.text(0, (showStats ? L.draftNameY : L.nameY) * k, def.name, {
    fontFamily: CONFIG.FONT, fontSize: Math.round((showStats ? 30 : 38) * k) + 'px', fontStyle: 'bold',
    color: '#ffffff', stroke: '#1d1f33', strokeThickness: Math.max(3, 6 * k),
  }).setOrigin(0.5);
  // 이름이 길면(화염 마법사, 그리폰 기수) 카드 폭에 맞게 줄인다
  if (name.width > w * 0.84) name.setScale((w * 0.84) / name.width);

  // 에너지 비용 (왼쪽 위 보라색 방울)
  const bx = -w / 2 + L.costInset * k;
  const by = -h / 2 + L.costInset * k;
  const bubble = scene.add.circle(bx, by, 28 * k, CONFIG.COLORS.energy).setStrokeStyle(5 * k, 0xffffff);
  const cost = scene.add.text(bx, by, String(def.cost), {
    fontFamily: CONFIG.FONT, fontSize: Math.round(34 * k) + 'px', fontStyle: 'bold', color: '#ffffff',
    stroke: '#3a1052', strokeThickness: Math.max(3, 5 * k),
  }).setOrigin(0.5);

  c.add([frame, icon, name, bubble, cost]);
  if (def.spell) {
    // 주문 카드: 틀을 보라색으로 + 오른쪽 위 "주문" 띠 (유닛 카드와 구별, RR-14)
    frame.setTint(0xd8b6ff);
    const tag = scene.add.text(w / 2 - 12 * k, -h / 2 + 14 * k, '주문', {
      fontFamily: CONFIG.FONT, fontSize: Math.round(24 * k) + 'px', fontStyle: 'bold', color: '#ffffff',
      backgroundColor: '#6a2fb8', padding: { x: Math.round(8 * k), y: Math.round(3 * k) },
    }).setOrigin(1, 0);
    c.add(tag);
  }

  if (showStats) {
    const stats = scene.add.text(0, L.draftStatsY * k, cardStatsLine(def), {
      fontFamily: CONFIG.FONT, fontSize: Math.round(19 * k) + 'px', color: '#ffe9a8', fontStyle: 'bold',
    }).setOrigin(0.5);
    if (stats.width > w * 0.9) stats.setScale((w * 0.9) / stats.width); // 주문 설명 줄이 길면 카드 폭에 맞게
    const desc = scene.add.text(0, L.draftDescY * k, def.desc, {
      fontFamily: CONFIG.FONT, fontSize: Math.round(17 * k) + 'px', color: '#d6dcff', align: 'center', lineSpacing: 2,
    }).setOrigin(0.5);
    c.add([stats, desc]);
  }

  c.frame = frame;
  c.cardW = w;
  c.cardH = h;
  return c;
}

// 곧 열릴 카드 (트로피로 열었지만 아직 유닛이 없는 새 카드): 어둡게 한 카드 틀 + 큰 ? + 이름 + "곧 열려요" 띠
function soonCardView(scene, x, y, key, w) {
  const c = scene.add.container(x, y);
  const frame = ART.fitWidth(scene.add.image(0, 0, 'card_frame'), w).setTint(0x8f98c4);
  const h = frame.displayHeight;
  const k = w / 200;
  const L = ART.placement('card_frame');
  const q = scene.add.text(0, L.iconY * k, '?', {
    fontFamily: CONFIG.FONT, fontSize: Math.round(120 * k) + 'px', fontStyle: 'bold', color: '#dfe6ff',
    stroke: '#1d1f33', strokeThickness: Math.max(4, 10 * k),
  }).setOrigin(0.5);
  const name = scene.add.text(0, L.nameY * k, PROGRESS.cardName(key), {
    fontFamily: CONFIG.FONT, fontSize: Math.round(34 * k) + 'px', fontStyle: 'bold', color: '#ffffff',
    stroke: '#1d1f33', strokeThickness: Math.max(3, 6 * k),
  }).setOrigin(0.5);
  if (name.width > w * 0.84) name.setScale((w * 0.84) / name.width);
  const tag = scene.add.text(0, (L.iconY + 62) * k, '곧 열려요', {
    fontFamily: CONFIG.FONT, fontSize: Math.round(24 * k) + 'px', fontStyle: 'bold', color: '#ffffff', backgroundColor: '#2f9f5f',
    padding: { x: Math.round(10 * k), y: Math.round(4 * k) },
  }).setOrigin(0.5);
  c.add([frame, q, name, tag]);
  c.frame = frame;
  c.cardW = w;
  c.cardH = h;
  return c;
}

// 둥근 버튼. setEnabled(false) 로 흐리게 만들 수 있다.
function createButton(scene, x, y, w, h, label, onClick, color = 0x2fbf71) {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const text = scene.add.text(0, -3, label, {
    fontFamily: CONFIG.FONT, fontSize: Math.round(h * 0.38) + 'px', fontStyle: 'bold', color: '#ffffff',
    stroke: '#1d1f33', strokeThickness: 6,
  }).setOrigin(0.5);
  const hit = scene.add.rectangle(0, 0, w, h, 0x000000, 0).setInteractive({ useHandCursor: true });
  c.add([g, text, hit]);

  let enabled = true;
  let down = false; // 눌려 있는 동안: 버튼 면이 아래 두께만큼 쑥 내려간다
  // 깊이 (RR-15): 버튼 높이의 약 10% 두께. 바닥 그림자 → 남색 바닥 → 진한 같은 색 옆면 → 면(누르면 내려감)
  const depth = Math.max(7, Math.round(h * 0.1));
  const draw = () => {
    g.clear();
    const col = enabled ? color : 0x5a5f72;
    const dy = down ? depth - 2 : 0;
    const fh = h - 4; // 면 높이
    g.fillStyle(0x000000, down ? 0.18 : 0.28);                         // 바닥에 떨어진 그림자
    g.fillRoundedRect(-w / 2 + 4, -h / 2 + depth + 6, w, fh, 20);
    g.fillStyle(0x1d1f33, 1);                                           // 아래 두께 (남색 테두리)
    g.fillRoundedRect(-w / 2, -h / 2 + depth, w, fh, 20);
    g.fillStyle(shade(col, -0.4), 1);                                   // 옆면 (진한 같은 색)
    g.fillRoundedRect(-w / 2 + 5, -h / 2 + depth - 4, w - 10, fh - 2, 18);
    g.fillStyle(col, 1);                                                // 면
    g.fillRoundedRect(-w / 2, -h / 2 + dy, w, fh, 20);
    // 위쪽 빛 (입체감)
    g.fillStyle(0xffffff, enabled ? (down ? 0.1 : 0.2) : 0.06);
    g.fillRoundedRect(-w / 2 + 8, -h / 2 + dy + 5, w - 16, Math.min(16, h * 0.18), 8);
    g.lineStyle(5, 0x1d1f33, 1);
    g.strokeRoundedRect(-w / 2, -h / 2 + dy, w, fh, 20);
    text.setY(-3 + dy);
    text.setAlpha(enabled ? 1 : 0.6);
  };
  draw();
  // 눌림 / 튕김 (scale 만 바꾸므로 버튼 위치·판정은 그대로)
  const squash = (to, ms, ease) => {
    scene.tweens.killTweensOf(c);
    scene.tweens.add({ targets: c, scaleX: to, scaleY: to, duration: ms, ease });
  };

  // 버튼 위에서 눌렀다가 버튼 위에서 뗄 때만 눌린 것으로 친다.
  // (다른 곳에서 끌던 손가락을 버튼 위에서 떼면 무시 — 예: 전투 중 카드를 끌다 결과 화면이 뜬 경우)
  let pressed = false;
  let lockedUntil = 0;
  const locked = () => performance.now() < lockedUntil;
  hit.on('pointerdown', () => {
    if (!enabled || locked()) return;
    pressed = true;
    down = true;
    draw();
    SOUND.play(scene, 'ui_soft'); // 눌리는 순간 부드러운 '퐁' (RR-12)
    squash(0.94, 70, 'Quad.easeOut');
  });
  hit.on('pointerout', () => {
    if (!pressed && !down) return;
    pressed = false;
    down = false;
    draw();
    squash(1, 120, 'Quad.easeOut');
  });
  hit.on('pointerup', () => {
    const wasPressed = pressed;
    pressed = false;
    if (down) {
      down = false;
      draw();
      // 놓으면 살짝 커졌다 돌아오는 튕김
      scene.tweens.killTweensOf(c);
      c.setScale(1.06);
      scene.tweens.add({ targets: c, scaleX: 1, scaleY: 1, duration: 240, ease: 'Back.easeOut' });
    }
    if (!enabled || !wasPressed || locked()) return;
    SOUND.play(scene, 'ui_click');
    onClick();
  });

  // ms 동안 눌리지 않게 (화면이 막 떴을 때 잘못 눌림 막기)
  c.lockFor = (ms) => {
    lockedUntil = performance.now() + ms;
    pressed = false;
  };

  c.setEnabled = (v) => {
    enabled = v;
    draw();
  };
  // 버튼 색 바꾸기 (예: 고른 난이도만 초록)
  c.setColor = (col) => {
    color = col;
    draw();
  };
  c.label = text;
  return c;
}

// 큰 창 (설정, 카드 자세히 보기 등). 어두운 바탕을 누르거나 ✕ 를 누르면 닫힌다.
//   돌려주는 것: { c(컨테이너), top, bottom, close(), open }
function panelBox(scene, { w = 620, h = 800, title = '', depth = 6000, onClose, color = 0x1d2140, line = 0x3b4270 } = {}) {
  const { WIDTH, HEIGHT } = CONFIG;
  const top = HEIGHT / 2 - h / 2;
  const c = scene.add.container(0, 0).setDepth(depth);
  const dim = scene.add.rectangle(0, SCREEN.TOP, WIDTH, SCREEN.H, 0x0b0e1a, 0.72).setOrigin(0).setInteractive();
  const g = scene.add.graphics();
  drawPanel(g, WIDTH / 2 - w / 2, top, w, h, { fill: color, line });
  // 창 안을 누르면 바탕 누름(닫기)으로 새지 않게
  const body = scene.add.rectangle(WIDTH / 2, HEIGHT / 2, w, h, 0x000000, 0).setInteractive();
  c.add([dim, g, body]);
  if (title) {
    c.add(scene.add.text(WIDTH / 2, top + 56, title, {
      fontFamily: CONFIG.FONT, fontSize: '44px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 8,
    }).setOrigin(0.5));
  }
  const x = scene.add.text(WIDTH / 2 + w / 2 - 46, top + 46, '✕', {
    fontFamily: CONFIG.FONT, fontSize: '44px', fontStyle: 'bold', color: '#c9cfe8',
  }).setOrigin(0.5).setInteractive({ useHandCursor: true });
  c.add(x);
  let closed = false;
  const box = {
    c, top, bottom: top + h,
    close() {
      if (closed) return;
      closed = true;
      c.destroy();
      if (onClose) onClose();
    },
    get open() { return !closed; },
  };
  x.on('pointerup', () => box.close());
  dim.on('pointerup', () => box.close());
  c.setScale(0.94);
  c.setAlpha(0);
  scene.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 150, ease: 'Back.easeOut' });
  return box;
}

// 글자를 넣는 창 (폰 글자판을 쓰려고 진짜 HTML 입력 칸을 게임 화면 위에 띄운다).
//   onOk(값) 이 문장을 돌려주면 그 문장을 빨갛게 보여 주고 창은 그대로, null/undefined 면 창을 닫는다.
function textInputBox(scene, { title, sub = '', placeholder = '', value = '', maxLength = 200, okLabel = '확인', hint = '', onOk, onCancel, depth = 6200 } = {}) {
  const { WIDTH, HEIGHT } = CONFIG;
  const y = HEIGHT / 2 - 20;
  const c = scene.add.container(0, 0).setDepth(depth);
  const dim = scene.add.rectangle(0, SCREEN.TOP, WIDTH, SCREEN.H, 0x0b0e1a, 0.78).setOrigin(0).setInteractive();
  const g = scene.add.graphics();
  drawPanel(g, 50, y - 240, WIDTH - 100, 450, { line: 0xffd23f, goldAlpha: 0.35 });
  const t1 = scene.add.text(WIDTH / 2, y - 185, title, {
    fontFamily: CONFIG.FONT, fontSize: '42px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 8,
  }).setOrigin(0.5);
  const t2 = scene.add.text(WIDTH / 2, y - 118, sub, {
    fontFamily: CONFIG.FONT, fontSize: '24px', color: '#c9cfe8', align: 'center', wordWrap: { width: WIDTH - 160 }, lineSpacing: 4,
  }).setOrigin(0.5);
  const msg = scene.add.text(WIDTH / 2, y + 62, hint, {
    fontFamily: CONFIG.FONT, fontSize: '22px', color: '#8a93b8', align: 'center', wordWrap: { width: WIDTH - 160 },
  }).setOrigin(0.5);
  c.add([dim, g, t1, t2, msg]);

  const el = document.createElement('input');
  el.type = 'text';
  el.maxLength = maxLength;
  el.autocomplete = 'off';
  el.spellcheck = false;
  el.placeholder = placeholder;
  el.setAttribute('enterkeyhint', 'done');
  el.setAttribute('autocapitalize', 'characters');
  el.value = value;
  el.className = 'rr-code-input rr-text-input';
  document.body.appendChild(el);
  const place = () => {
    const r = scene.game.canvas.getBoundingClientRect();
    const s = r.width / WIDTH;
    Object.assign(el.style, {
      left: r.left + (WIDTH / 2 - 270) * s + 'px',
      top: SCREEN.toPageY(y - 50, r) + 'px',
      width: 540 * s + 'px',
      height: 84 * s + 'px',
      fontSize: Math.max(13, 26 * s) + 'px',
      borderRadius: 16 * s + 'px',
    });
  };
  place();
  scene.scale.on('resize', place);
  window.addEventListener('resize', place);

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    scene.scale.off('resize', place);
    window.removeEventListener('resize', place);
    el.remove();
    c.destroy();
  };
  scene.events.once('shutdown', close);
  const ok = () => {
    const err = onOk ? onOk(el.value.trim()) : null;
    if (err) {
      msg.setText(err).setColor('#ff9b9b');
      el.focus();
      return;
    }
    close();
  };
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
  c.add(createButton(scene, WIDTH / 2 + 115, y + 140, 210, 86, okLabel, ok));
  c.add(createButton(scene, WIDTH / 2 - 115, y + 140, 210, 86, '취소', () => { close(); if (onCancel) onCancel(); }, 0x5a5f8a));
  setTimeout(() => { if (!closed) el.focus(); }, 50);
  return { close, get open() { return !closed; } };
}

// 글자를 클립보드에 복사 (안 되는 브라우저는 숨은 입력 칸으로). 성공하면 true
async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) { /* 아래 방법으로 */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (e) {
    return false;
  }
}
