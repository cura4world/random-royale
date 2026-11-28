// 여러 화면에서 같이 쓰는 UI 조각: 카드 모양, 버튼.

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

  if (showStats) {
    const stats = scene.add.text(0, L.draftStatsY * k, `체력 ${def.hp}   공격 ${def.damage}`, {
      fontFamily: CONFIG.FONT, fontSize: Math.round(19 * k) + 'px', color: '#ffe9a8', fontStyle: 'bold',
    }).setOrigin(0.5);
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
  const draw = () => {
    g.clear();
    const col = enabled ? color : 0x5a5f72;
    g.fillStyle(0x1d1f33, 1);
    g.fillRoundedRect(-w / 2, -h / 2 + 6, w, h, 20);
    g.fillStyle(col, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h - 4, 20);
    g.lineStyle(5, 0x1d1f33, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 20);
    text.setAlpha(enabled ? 1 : 0.6);
  };
  draw();

  // 버튼 위에서 눌렀다가 버튼 위에서 뗄 때만 눌린 것으로 친다.
  // (다른 곳에서 끌던 손가락을 버튼 위에서 떼면 무시 — 예: 전투 중 카드를 끌다 결과 화면이 뜬 경우)
  let pressed = false;
  let lockedUntil = 0;
  const locked = () => performance.now() < lockedUntil;
  hit.on('pointerdown', () => {
    if (!enabled || locked()) return;
    pressed = true;
    c.setScale(0.95);
  });
  hit.on('pointerout', () => {
    pressed = false;
    c.setScale(1);
  });
  hit.on('pointerup', () => {
    c.setScale(1);
    const wasPressed = pressed;
    pressed = false;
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
