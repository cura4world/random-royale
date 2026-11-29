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

// 묻는 창 (예: "정말 나갈까요?"). cancelLabel 이 없으면 확인 버튼 하나만.
function confirmBox(scene, { title, sub = '', okLabel = '확인', cancelLabel = '취소', okColor = 0xe0524d, onOk, onCancel }) {
  const { WIDTH, HEIGHT } = CONFIG;
  const depth = 6500;
  const y = HEIGHT / 2;
  const c = scene.add.container(0, 0).setDepth(depth);
  const dim = scene.add.rectangle(0, 0, WIDTH, HEIGHT, 0x0b0e1a, 0.72).setOrigin(0).setInteractive();
  const g = scene.add.graphics();
  g.fillStyle(0x1d2140, 1);
  g.fillRoundedRect(70, y - 190, WIDTH - 140, 360, 30);
  g.lineStyle(5, 0x3b4270, 1);
  g.strokeRoundedRect(70, y - 190, WIDTH - 140, 360, 30);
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

// 화면 아래쪽에 잠깐 뜨는 안내 글
function quickToast(scene, msg, y = CONFIG.HEIGHT - 150) {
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
  let down = false; // 눌려 있는 동안: 버튼 면이 그림자 쪽으로 내려간다
  const draw = () => {
    g.clear();
    const col = enabled ? color : 0x5a5f72;
    const dy = down ? 4 : 0;
    g.fillStyle(0x1d1f33, 1);
    g.fillRoundedRect(-w / 2, -h / 2 + 6, w, h, 20);
    g.fillStyle(col, 1);
    g.fillRoundedRect(-w / 2, -h / 2 + dy, w, h - 4, 20);
    // 위쪽 빛 (입체감)
    g.fillStyle(0xffffff, enabled ? 0.18 : 0.06);
    g.fillRoundedRect(-w / 2 + 8, -h / 2 + dy + 5, w - 16, Math.min(16, h * 0.18), 8);
    g.lineStyle(5, 0x1d1f33, 1);
    g.strokeRoundedRect(-w / 2, -h / 2 + dy, w, h - (down ? 4 : 0), 20);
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
