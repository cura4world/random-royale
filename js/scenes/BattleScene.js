// 전투 화면: 탑 2개, 에너지 바, 카드 4장, 유닛 전투, 합체, 타이머.
//   mode 'solo'  혼자 하기 (상대는 컴퓨터 EnemyAI)
//   mode 'host'  친구 대결의 방장 폰: 전투를 계산하고, 상대(위쪽 편)는 친구 폰의 입력으로 움직인다 (js/duel.js)
//   mode 'guest' 친구 대결의 상대 폰: 계산하지 않고 방장 폰이 보내 주는 상태를 그린다 (자기 진영이 아래로 보이게 뒤집어서)
class BattleScene extends Phaser.Scene {
  constructor(key = 'Battle') {
    super(key);
  }

  init(data) {
    this.mode = data.mode || 'solo';
    this.duel = null;
    this.held = false;    // 혼자 하기에서 "정말 나갈까요?" 창이 떠 있는 동안 멈춤
    this.leaveBox = null;
    this.levelKey = data.levelKey && CONFIG.AI.LEVELS[data.levelKey] ? data.levelKey : SETTINGS.level();
    this.practice = !!data.practice; // 연습: 트로피가 바뀌지 않는 판
    // 로비 "전투"로 시작한 혼자 하기 판만 트로피·골드가 바뀐다 (연습·친구 대결·자동 대전 도구는 그대로)
    this.ranked = this.mode === 'solo' && !this.practice && !!data.ranked;
    this.deck = data.deck || EnemyAI.buildDeck('easy');
    // 컴퓨터 덱: 카드 고르기 화면에서 만든 것(상대 덱 공개)을 받고, 없으면 같은 규칙으로 만든다
    this.enemyDeck = data.enemyDeck || EnemyAI.buildDeck(this.levelKey);
    this.units = [];
    this.projectiles = [];
    this.energy = CONFIG.ENERGY_START;
    this.timeLeft = CONFIG.MATCH_SECONDS;
    this.phase = 'intro'; // intro(VS·3·2·1) → playing → ending → (결과 화면)
    this.introObjs = [];
    this.drag = null;
    this.speed = 1;
    this.lastResult = null;
    this.stats = {
      player: { spawned: 0, merges: 0 },
      enemy: { spawned: 0, merges: 0 },
    };
  }

  create() {
    SCREEN.fit(this); // 폰 비율만큼 늘어난 화면에서 기준 화면(720x1280)을 가운데로 (js/screen.js)
    const L = CONFIG.LAYOUT;
    const { WIDTH, HEIGHT } = CONFIG;

    // 경기장 (혼자 하기는 지금 아레나의 배경, 친구 대결은 아레나 1 배경)
    const bgKey = this.mode === 'solo' ? ART.arenaBg(this, PROGRESS.arena().n) : 'arena_bg';
    this.add.image(0, L.ARENA_TOP, bgKey).setOrigin(0).setDisplaySize(WIDTH, L.ARENA_BOTTOM - L.ARENA_TOP).setDepth(-10);

    // 카드를 끄는 동안 보이는 "놓을 수 있는 곳" 표시
    const z = L.PLAYER_ZONE;
    this.zoneHint = this.add.graphics().setDepth(5).setVisible(false);
    this.zoneHint.fillStyle(0xffffff, 0.14);
    this.zoneHint.fillRoundedRect(z.x, z.y, z.w, z.h, 16);
    this.zoneHint.lineStyle(4, 0xffffff, 0.6);
    this.zoneHint.strokeRoundedRect(z.x, z.y, z.w, z.h, 16);

    // 탑
    this.towers = {
      enemy: new Tower(this, 'enemy', L.ENEMY_TOWER.x, L.ENEMY_TOWER.y),
      player: new Tower(this, 'player', L.PLAYER_TOWER.x, L.PLAYER_TOWER.y),
    };

    this.createTopBar();
    this.createBottomPanel();
    this.setupDragInput();

    if (this.mode === 'solo') this.ai = new EnemyAI(this, this.enemyDeck, this.levelKey);
    else DUEL.attach(this); // 친구 대결: this.duel (방장이면 this.ai 자리에 친구 쪽 에너지)
    this.setSpeed(1); // 다시 시작할 때 이전 배속이 남지 않게

    if (CONFIG.DEBUG) this.setupDebug();

    this.lastTick = null;
    SOUND.ensureMusic(this);
    SOUND.music(this, 'music_battle');
    fadeInScene(this, 200);
    this.startIntro();
  }

  // ---------------- 전투 시작 연출: 두 덱 VS → 3·2·1 → 시작! (약 3초) ----------------
  // 이 동안은 시간·에너지·컴퓨터가 멈춰 있다. 친구 폰은 '1' 뒤에 방장이 시작할 때 함께 시작한다.
  startIntro() {
    const { WIDTH, HEIGHT } = CONFIG;
    const L = CONFIG.LAYOUT;
    const add = (o) => { this.introObjs.push(o); return o; };
    const dim = add(this.add.rectangle(0, SCREEN.TOP, WIDTH, SCREEN.H, 0x0b0e1a, 0.62).setOrigin(0).setDepth(4600));
    const oppName = this.mode === 'solo' ? `컴퓨터 · ${CONFIG.AI.LEVELS[this.levelKey].label}` : DUEL.oppLabel();
    const myName = this.mode === 'solo' ? '나' : DUEL.myLabel();
    const band = (y, name, deck, color, fromX) => {
      const c = add(this.add.container(fromX, y).setDepth(4610));
      const g = this.add.graphics();
      g.fillStyle(0x1d2140, 0.95);
      g.fillRoundedRect(-330, -105, 660, 210, 26);
      g.lineStyle(5, color, 1);
      g.strokeRoundedRect(-330, -105, 660, 210, 26);
      c.add(g);
      c.add(this.add.text(0, -72, name, {
        fontFamily: CONFIG.FONT, fontSize: '34px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 6,
      }).setOrigin(0.5));
      deck.forEach((key, i) => c.add(createCardView(this, -225 + i * 150, 22, key, 104)));
      this.tweens.add({ targets: c, x: WIDTH / 2, duration: 380, ease: 'Back.easeOut' });
      return c;
    };
    const top = band(L.ENEMY_TOWER.y + 70, oppName, this.enemyDeck, CONFIG.COLORS.enemy, -WIDTH);
    const bottom = band(L.PLAYER_TOWER.y - 90, myName, this.deck, CONFIG.COLORS.player, WIDTH * 2);
    const vs = add(this.add.text(WIDTH / 2, L.RIVER_Y, 'VS', {
      fontFamily: CONFIG.FONT, fontSize: '130px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 14,
    }).setOrigin(0.5).setDepth(4620).setScale(3).setAlpha(0));
    this.tweens.add({ targets: vs, scale: 1, alpha: 1, delay: 250, duration: 300, ease: 'Back.easeOut', onStart: () => SOUND.play(this, 'deck_reveal') });
    // VS 를 치우고 3·2·1
    this.time.delayedCall(1250, () => {
      this.tweens.add({ targets: [top, bottom, vs], alpha: 0, duration: 220 });
      this.tweens.add({ targets: dim, alpha: 0.25, duration: 220 });
    });
    [3, 2, 1].forEach((n, i) => this.time.delayedCall(1450 + i * 550, () => this.countdown(String(n))));
    // 혼자 하기·방장은 스스로 시작, 친구 폰은 방장이 시작했다고 알려 줄 때 (DuelGuest)
    if (this.mode !== 'guest') this.time.delayedCall(1450 + 3 * 550, () => this.finishIntro());
  }

  countdown(label) {
    if (this.phase !== 'intro') return;
    const t = this.add.text(CONFIG.WIDTH / 2, CONFIG.LAYOUT.RIVER_Y, label, {
      fontFamily: CONFIG.FONT, fontSize: '170px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 16,
    }).setOrigin(0.5).setDepth(4630).setScale(1.9).setAlpha(0);
    this.introObjs.push(t);
    this.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 200, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, alpha: 0, scale: 0.7, delay: 360, duration: 160 });
    SOUND.play(this, 'tick');
  }

  // 연출을 끝내고 전투 시작 (테스트 도우미·자동 대전은 바로 부른다)
  finishIntro() {
    if (this.phase !== 'intro') return;
    this.phase = 'playing';
    this.introObjs.forEach((o) => { this.tweens.killTweensOf(o); o.destroy(); });
    this.introObjs = [];
    this.toast('시작!', '#ffd23f', 64);
    SOUND.play(this, 'start');
    const cam = this.cameras.main;
    cam.setZoom(1.04);
    this.tweens.add({ targets: cam, zoom: 1, duration: 260, ease: 'Quad.easeOut' });
  }

  skipIntro() {
    this.finishIntro();
  }

  // 안드로이드 뒤로 가기: 정말 나갈까요? (친구 대결이면 상대 폰에 "나갔어요")
  onBack() {
    if (this.leaveBox && this.leaveBox.open) { this.leaveBox.close(); this.held = false; return; }
    if (this.phase === 'ending') return; // 곧 결과 화면
    this.cancelDrag();
    const duel = this.mode !== 'solo';
    if (!duel) this.held = true; // 혼자 하기는 묻는 동안 멈춤 (친구 대결은 상대가 있어 멈출 수 없음)
    this.leaveBox = confirmBox(this, {
      title: '정말 나갈까요?',
      sub: duel ? `대결이 끝나고 ${DUEL.oppLabel()}에게는\n'나갔어요'로 알려져요.` : '이번 판은 결과 없이 끝나요.',
      okLabel: '나가기',
      cancelLabel: '계속하기',
      onOk: () => {
        if (duel) DUEL.leave(this);
        else goScene(this, 'Title');
      },
      onCancel: () => { this.held = false; },
    });
  }

  // ---------------- 화면 위·아래 ----------------
  // 위 칸: 화면 맨 위(노치 뒤)부터 경기장 위 끝(LAYOUT.TOP_BAR)까지. 폰이 길수록 넓어진다.
  //   왼쪽 위  상대 이름 · 한 줄 정보(트로피 걸림 / 연습 / 친구와 전적) · 상대 덱 4장
  //   오른쪽 위 "남은 시간" 상자 (그 왼쪽에 소리 버튼, 난이도·연결 상태)
  //   남는 곳  하늘·구름·섬 절벽 장식 (경기장이 하늘섬 위에 떠 있는 모습)
  createTopBar() {
    const { WIDTH } = CONFIG;
    const L = CONFIG.LAYOUT;
    const T = SCREEN.SAFE_TOP;
    const bottom = L.TOP_BAR;
    const avail = bottom - T;                    // 안전 영역 안의 위 칸 높이 (기준 화면이면 70)
    const rows = avail >= 150 ? 3 : avail >= 104 ? 2 : 1;
    const hudH = rows === 3 ? 140 : rows === 2 ? Math.min(avail, 110) : avail;
    const hudBottom = T + hudH;
    const D = 3000;

    // 장식: 하늘과 구름 (HUD 와 경기장 사이가 비면)
    if (bottom - hudBottom > 6) this.drawSkyDecor(hudBottom - 20, bottom);
    // HUD 판 (화면 맨 위부터)
    const g = this.add.graphics().setDepth(D);
    g.fillStyle(0x161a33, 1);
    g.fillRect(0, SCREEN.TOP, WIDTH, hudBottom - SCREEN.TOP);
    g.fillStyle(0x232a55, 1);
    g.fillRect(0, hudBottom - 6, WIDTH, 6);
    g.fillStyle(0x0b0e1a, 1);
    g.fillRect(0, hudBottom, WIDTH, 3);
    // 섬 가장자리 (경기장 위 끝의 바위 턱)
    this.drawLedge(bottom, -1);

    // 오른쪽: 남은 시간 상자
    const boxW = 158;
    const boxH = Math.max(58, Math.min(hudH - 14, 104));
    const boxX = WIDTH - 12 - boxW;
    const boxY = T + (hudH - boxH) / 2;
    const tb = this.add.graphics().setDepth(D + 1);
    tb.fillStyle(0x0b0e1a, 0.95);
    tb.fillRoundedRect(boxX, boxY, boxW, boxH, 16);
    tb.lineStyle(3, 0xffd23f, 0.85);
    tb.strokeRoundedRect(boxX, boxY, boxW, boxH, 16);
    const big = boxH >= 84;
    if (big) {
      this.add.text(boxX + boxW / 2, boxY + 20, '남은 시간', {
        fontFamily: CONFIG.FONT, fontSize: '20px', fontStyle: 'bold', color: '#ffd23f',
      }).setOrigin(0.5).setDepth(D + 2);
    }
    this.timerText = this.add.text(boxX + boxW / 2, big ? boxY + boxH / 2 + 13 : boxY + boxH / 2, '2:00', {
      fontFamily: CONFIG.FONT, fontSize: big ? '46px' : '38px', fontStyle: 'bold', color: '#ffffff', stroke: '#0b0e1a', strokeThickness: 6,
    }).setOrigin(0.5).setDepth(D + 2);

    // 왼쪽: 상대 이름 · 한 줄 정보 · 덱
    const name = this.mode === 'solo' ? `컴퓨터 · ${CONFIG.AI.LEVELS[this.levelKey].label}` : DUEL.oppLabel();
    let info;
    if (this.mode !== 'solo') info = `전적 ${PROFILE.recordText(NET.oppId)}`;
    else if (this.ranked) info = `🏆 이기면 +${CONFIG.REWARDS.win.trophies}`;
    else info = this.practice ? '연습 · 트로피 그대로' : '트로피 그대로';
    const leftW = boxX - 24 - 20 - 64;           // 소리 버튼 자리를 뺀 왼쪽 폭
    const nameY = rows === 3 ? T + 30 : rows === 2 ? T + 28 : T + avail / 2;
    const nameText = this.add.text(20, nameY, '● ' + name, {
      fontFamily: CONFIG.FONT, fontSize: rows === 1 ? '24px' : '28px', fontStyle: 'bold', color: '#ff8a8a', stroke: '#0b0e1a', strokeThickness: 4,
    }).setOrigin(0, 0.5).setDepth(D + 1);
    const maxName = rows === 1 ? 190 : leftW;
    if (nameText.width > maxName) nameText.setScale(maxName / nameText.width);
    let deckY;
    let deckX0;
    if (rows === 3) {
      const it = this.add.text(22, T + 64, info, {
        fontFamily: CONFIG.FONT, fontSize: '21px', fontStyle: 'bold', color: '#ffd98a',
      }).setOrigin(0, 0.5).setDepth(D + 1);
      if (it.width > leftW) it.setScale(leftW / it.width);
      deckY = T + 106;
      deckX0 = 44;
    } else if (rows === 2) {
      deckY = T + 76;
      deckX0 = 44;
      const it = this.add.text(deckX0 + 4 * 46, deckY, info, {
        fontFamily: CONFIG.FONT, fontSize: '19px', fontStyle: 'bold', color: '#ffd98a',
      }).setOrigin(0, 0.5).setDepth(D + 1);
      const room = leftW - deckX0 - 4 * 46;
      if (it.width > room) it.setScale(Math.max(0.5, room / it.width));
    } else {
      deckY = nameY;
      deckX0 = 20 + nameText.displayWidth + 30;
    }
    // 상대 덱 4장 (작은 얼굴) — 상대가 무엇을 낼 수 있는지 보면서 작전을 세운다
    const r = rows === 1 ? 17 : 21;
    this.enemyDeck.forEach((key, i) => {
      const x = deckX0 + i * (r * 2 + 4);
      this.add.circle(x, deckY, r, 0x2a2f55).setStrokeStyle(3, 0xef4444, 0.9).setDepth(D + 1);
      const img = this.add.image(x, deckY, UNITS[key].art).setDepth(D + 2);
      ART.faceCrop(img, key);
      img.setScale((r * 1.5) / img.frame.realHeight / ART.faceSide(img, key));
      this.faceCenter(img, x, deckY);
    });

    // 소리 버튼 · 난이도(혼자) 또는 연결 상태(친구 대결)
    const midY = rows === 1 ? T + avail / 2 : T + hudH / 2;
    SOUND.addMuteButton(this, boxX - 34, rows === 1 ? midY : boxY + 24, D + 2).setFontSize(30);
    const soloLabel = this.practice ? '연습' : '';
    this.topRightText = this.add.text(boxX - 14, rows === 1 ? midY : boxY + boxH - 14, this.mode === 'solo' ? soloLabel : '', {
      fontFamily: CONFIG.FONT, fontSize: '19px', color: '#8a93b8', align: 'right',
    }).setOrigin(1, rows === 1 ? 0.5 : 1).setDepth(D + 2);
    if (rows === 1) this.topRightText.setX(boxX - 60);
  }

  // 위 칸 아래쪽의 하늘·구름 (경기장 섬이 하늘에 떠 있는 느낌). 무작위 없이 늘 같은 자리
  drawSkyDecor(y0, y1) {
    const { WIDTH } = CONFIG;
    const g = this.add.graphics().setDepth(2990);
    const h = y1 - y0;
    const steps = 8;
    for (let i = 0; i < steps; i++) {
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.ValueToColor(0x2b4c8f), Phaser.Display.Color.ValueToColor(0x7cc0ee), steps - 1, i);
      g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b), 1);
      g.fillRect(0, y0 + (h * i) / steps, WIDTH, h / steps + 1);
    }
    // 구름 덩이 (흰 동그라미 겹치기)
    const clouds = [[70, 0.55, 1], [250, 0.8, 0.8], [430, 0.5, 1.1], [610, 0.75, 0.9], [690, 0.35, 0.7], [160, 0.3, 0.6], [520, 0.25, 0.65]];
    clouds.forEach(([x, fy, s]) => {
      const cy = y0 + h * fy;
      g.fillStyle(0xffffff, 0.85);
      [[-34, 6, 26], [0, -4, 34], [34, 6, 26], [62, 12, 18], [-60, 12, 16]].forEach(([dx, dy, rr]) => g.fillCircle(x + dx * s, cy + dy * s, rr * s));
      g.fillStyle(0xd6e9fb, 0.9);
      g.fillRect(x - 70 * s, cy + 12 * s, 140 * s, 10 * s);
    });
  }

  // 섬 가장자리 바위 턱: dir -1 = 경기장 위 끝(바위가 아래로 걸침), +1 = 경기장 아래 끝
  drawLedge(y, dir) {
    const { WIDTH } = CONFIG;
    const g = this.add.graphics().setDepth(2995);
    const pts = [];
    const n = 24;
    for (let i = 0; i <= n; i++) {
      const x = (WIDTH * i) / n;
      const bump = [5, 9, 4, 11, 6, 8, 3, 10][i % 8];
      pts.push(new Phaser.Geom.Point(x, y + dir * -bump));
    }
    pts.push(new Phaser.Geom.Point(WIDTH, y + dir * 18), new Phaser.Geom.Point(0, y + dir * 18));
    g.fillStyle(0x6b5a48, 1);
    g.fillPoints(pts, true);
    g.lineStyle(4, 0x1d1f33, 1);
    g.strokePoints(pts.slice(0, n + 1), false);
    // 풀 줄무늬
    g.fillStyle(0x58b947, 1);
    for (let i = 0; i < n; i += 2) {
      const x = (WIDTH * i) / n + 6;
      g.fillTriangle(x, y + dir * -2, x + 8, y + dir * -2, x + 4, y + dir * -10);
    }
  }

  // 아래 칸: 경기장 아래 끝부터 화면 맨 아래(홈 막대 뒤)까지. 에너지 바 + 카드 4장 (폰이 길수록 여유 있게)
  createBottomPanel() {
    const { WIDTH } = CONFIG;
    const top = CONFIG.LAYOUT.ARENA_BOTTOM;
    const B = SCREEN.SAFE_BOTTOM;
    const avail = B - top;                       // 기준 화면이면 295
    const extra = Math.max(0, avail - 295);
    const D = 3000;

    // 진한 파랑 판 + 비스듬한 무늬 + 위 끝 금색 줄
    const g = this.add.graphics().setDepth(D);
    g.fillStyle(0x18204a, 1);
    g.fillRect(0, top, WIDTH, SCREEN.BOTTOM - top);
    g.fillStyle(0x1f2a5c, 1);
    g.fillRect(0, top, WIDTH, Math.min(120, avail * 0.4));
    g.lineStyle(10, 0xffffff, 0.035);
    for (let x = -SCREEN.BOTTOM; x < WIDTH; x += 46) g.lineBetween(x, SCREEN.BOTTOM, x + (SCREEN.BOTTOM - top), top);
    g.fillStyle(0x0b0e1a, 1);
    g.fillRect(0, top, WIDTH, 6);
    g.fillStyle(0xffd23f, 0.85);
    g.fillRect(0, top + 6, WIDTH, 3);
    this.drawLedge(top, 1);

    // 에너지: 큰 숫자 방울 + 10칸 바 + "최대 10"
    const barY = top + 44 + Math.round(extra * 0.18);
    const barX = 112;
    const barW = 500;
    const barH = 40;
    this.energyBar = { x: barX, w: barW };
    const eg = this.add.graphics().setDepth(D + 1);
    eg.fillStyle(0x0b0e1a, 1);
    eg.fillRoundedRect(barX - 5, barY - barH / 2 - 5, barW + 10, barH + 10, 14);
    this.energyFill = this.add.rectangle(barX, barY, barW, barH, CONFIG.COLORS.energy).setOrigin(0, 0.5).setDepth(D + 2);
    const shine = this.add.rectangle(barX, barY - barH / 2 + 7, barW, 8, 0xffffff, 0.22).setOrigin(0, 0.5).setDepth(D + 3);
    this.energyShine = shine;
    const dg = this.add.graphics().setDepth(D + 3);
    dg.lineStyle(4, 0x0b0e1a, 1);
    for (let i = 1; i < CONFIG.ENERGY_MAX; i++) {
      const x = barX + (barW / CONFIG.ENERGY_MAX) * i;
      dg.lineBetween(x, barY - barH / 2, x, barY + barH / 2);
    }
    this.add.text(barX + barW + 46, barY, `최대\n${CONFIG.ENERGY_MAX}`, {
      fontFamily: CONFIG.FONT, fontSize: '20px', fontStyle: 'bold', color: '#d9b8ff', align: 'center', lineSpacing: -4,
    }).setOrigin(0.5).setDepth(D + 1);
    this.add.circle(58, barY, 38, 0x0b0e1a).setDepth(D + 3);
    this.add.circle(58, barY, 34, CONFIG.COLORS.energy).setStrokeStyle(5, 0xffffff).setDepth(D + 3);
    this.energyText = this.add.text(58, barY, '5', {
      fontFamily: CONFIG.FONT, fontSize: '42px', fontStyle: 'bold', color: '#ffffff', stroke: '#3a1052', strokeThickness: 6,
    }).setOrigin(0.5).setDepth(D + 4);

    // 카드 4장: 얼굴 중심 그림 + 아래 가운데 비용 배지 (끌어서 낸다)
    const hint = extra >= 44;
    const cardsTop = barY + barH / 2 + 18;
    const cardsBottom = B - (hint ? 40 : 8);
    const cardW = Math.max(120, Math.min(160, Math.floor((cardsBottom - cardsTop) / 1.26)));
    const cardH = Math.round(cardW * 1.26);
    const cardY = Math.round((cardsTop + cardsBottom) / 2);
    const gap = cardW + 16;
    this.cardViews = [];
    for (let i = 0; i < CONFIG.HAND_SIZE; i++) {
      const x = WIDTH / 2 + (i - (CONFIG.HAND_SIZE - 1) / 2) * gap;
      const key = this.deck[i];
      const card = this.handCard(x, cardY, key, cardW, cardH).setDepth(3010);
      card.key = key;
      card.homeY = cardY;
      card.homeX = x;
      card.frame.setInteractive({ useHandCursor: true });
      card.frame.on('pointerdown', (p) => this.startDrag(i, p));
      this.cardViews.push(card);
    }

    if (hint) {
      this.add.text(WIDTH / 2, B - 20, '카드를 끌어서 내 진영(아래쪽)에 놓으세요', {
        fontFamily: CONFIG.FONT, fontSize: '20px', color: '#8a93b8',
      }).setOrigin(0.5).setDepth(D + 1);
    }
  }

  // 손에 든 카드 한 장: 얼굴·상반신을 크게 (ART.faceCrop), 이름은 작게, 에너지 비용은 아래 가운데 둥근 배지
  handCard(x, y, key, w, h) {
    const def = UNITS[key];
    const c = this.add.container(x, y);
    const k = w / 160;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(-w / 2 + 3, -h / 2 + 6, w, h, 18 * k);
    g.fillStyle(0x1d1f33, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 18 * k);
    g.fillStyle(0x3a5fc0, 1);
    g.fillRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, 15 * k);
    // 그림 창 (위가 밝은 하늘색)
    const pad = 9 * k;
    const winW = w - pad * 2;
    const winH = winW;
    const wx = -w / 2 + pad;
    const wy = -h / 2 + pad;
    g.fillStyle(0x86c7f2, 1);
    g.fillRoundedRect(wx, wy, winW, winH, 11 * k);
    g.fillStyle(0x5f9fe0, 1);
    g.fillRoundedRect(wx, wy + winH * 0.55, winW, winH * 0.45, { tl: 0, tr: 0, bl: 11 * k, br: 11 * k });
    c.add(g);
    const img = this.add.image(0, 0, def.art);
    ART.faceCrop(img, key);
    const side = ART.faceSide(img, key);           // 잘라 낸 네모 한 변 (그림 픽셀)
    img.setScale(winW / (side * img.frame.realHeight));
    this.faceCenter(img, 0, wy + winH / 2);
    c.add(img);
    // 이름 (작게, 그림 창 아래쪽 어두운 띠 위)
    const strip = this.add.graphics();
    strip.fillStyle(0x0b0e1a, 0.55);
    strip.fillRect(wx, wy + winH - 26 * k, winW, 26 * k);
    const name = this.add.text(0, wy + winH - 13 * k, def.name, {
      fontFamily: CONFIG.FONT, fontSize: Math.round(19 * k) + 'px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 3,
    }).setOrigin(0.5);
    if (name.width > winW - 8) name.setScale((winW - 8) / name.width);
    // 테두리 (그림 창 위에 한 번 더)
    const rim = this.add.graphics();
    rim.lineStyle(3 * k, 0x1d1f33, 1);
    rim.strokeRoundedRect(wx, wy, winW, winH, 11 * k);
    // 비용 배지 (아래 가운데)
    const by = h / 2 - 22 * k;
    const badge = this.add.circle(0, by, 24 * k, CONFIG.COLORS.energy).setStrokeStyle(4 * k, 0xffffff);
    const cost = this.add.text(0, by, String(def.cost), {
      fontFamily: CONFIG.FONT, fontSize: Math.round(32 * k) + 'px', fontStyle: 'bold', color: '#ffffff', stroke: '#3a1052', strokeThickness: Math.max(3, 5 * k),
    }).setOrigin(0.5);
    const frame = this.add.rectangle(0, 0, w, h, 0x000000, 0);
    c.add([strip, name, rim, badge, cost, frame]);
    c.frame = frame;
    c.cardW = w;
    c.cardH = h;
    return c;
  }

  // 얼굴 자르기를 한 그림을, 잘라 낸 네모의 가운데가 (x, y) 에 오게 놓는다
  faceCenter(img, x, y) {
    const cr = img._faceRect;
    img.setOrigin(0, 0);
    img.setPosition(x - (cr.x + cr.w / 2) * img.scaleX, y - (cr.y + cr.h / 2) * img.scaleY);
  }

  updateHud() {
    const t = Math.max(0, Math.ceil(this.timeLeft));
    this.timerText.setText(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    this.timerText.setColor(t <= 10 ? '#ff5a5a' : '#ffffff');

    this.energyFill.setScale(this.energy / CONFIG.ENERGY_MAX, 1);
    this.energyShine.setScale(this.energy / CONFIG.ENERGY_MAX, 1);
    this.energyText.setText(String(Math.floor(this.energy)));

    this.cardViews.forEach((card) => {
      const ok = this.energy >= UNITS[card.key].cost;
      card.setAlpha(ok ? 1 : 0.45);
    });
  }

  // ---------------- 카드 끌어서 놓기 ----------------
  setupDragInput() {
    this.input.on('pointermove', (p) => this.moveDrag(p));
    this.input.on('pointerup', (p) => this.endDrag(p, true));
    this.input.on('pointerupoutside', (p) => this.endDrag(p, false));
  }

  // 손가락 화면 위치 → 게임(전장) 좌표. Phaser 의 pointer.worldX/Y 는 카메라를 옮긴 화면(SCREEN.fit)이나
  // 배율에서 끄는 동안 갱신되지 않을 때가 있어서, 카메라로 직접 바꾼다 (RR-10: 놓는 자리가 아래로 밀리던 원인)
  toWorld(p) {
    const w = this.cameras.main.getWorldPoint(p.x, p.y);
    return { x: w.x, y: w.y };
  }

  startDrag(slot, pointer) {
    if (this.phase !== 'playing' || this.drag) return;
    const card = this.cardViews[slot];
    const def = UNITS[card.key];
    const wp = this.toWorld(pointer);

    const ghost = this.add.container(wp.x, wp.y).setDepth(3500);
    const r = def.radius;
    if (def.projectile) {
      ghost.add(this.add.circle(0, 0, def.range + r, 0xffffff, 0.08).setStrokeStyle(3, 0xffffff, 0.5));
    }
    // 실제 유닛과 같은 배치표(art.js)로, 실제로 나올 자리(여러 마리면 그 수만큼)에 그린다
    const imgs = [];
    const lift = def.flying ? (ART.placement(def.art).lift || 1.2) * r : 0;
    for (const o of BattleScene.spawnOffsets(def)) {
      const base = ART.place(this.add.image(o.x, o.y, 'unit_base_player'), 'unit_base_player', r, o.y);
      const img = ART.place(this.add.image(o.x, o.y, def.art), def.art, r, o.y - lift);
      ghost.add([base, img]);
      imgs.push(img);
    }
    ghost.setAlpha(0.8);

    this.drag = { slot, key: card.key, ghost, imgs, pointerId: pointer.id, valid: false, x: wp.x, y: wp.y };
    SOUND.play(this, 'card_drag');
    card.y = card.homeY - 16;
    this.zoneHint.setVisible(true);
    this.moveDrag(pointer);
  }

  moveDrag(p) {
    const d = this.drag;
    if (!d || p.id !== d.pointerId) return;
    // 손가락에 가려지지 않게 터치일 때는 조금 위에 띄운다
    const offset = p.wasTouch ? -90 : 0;
    const wp = this.toWorld(p);
    d.x = wp.x;
    d.y = wp.y + offset;
    d.ghost.setPosition(d.x, d.y);
    const enoughEnergy = this.energy >= UNITS[d.key].cost;
    d.valid = this.inZone('player', d.x, d.y) && enoughEnergy;
    d.imgs.forEach((img) => (d.valid ? img.clearTint() : img.setTint(0xff7070)));
  }

  endDrag(p, insideCanvas) {
    const d = this.drag;
    if (!d || p.id !== d.pointerId) return;
    this.drag = null;
    d.ghost.destroy();
    this.zoneHint.setVisible(false);
    const card = this.cardViews[d.slot];
    card.y = card.homeY;

    if (!insideCanvas || this.phase !== 'playing') return;
    if (d.y > CONFIG.LAYOUT.ARENA_BOTTOM) return; // 카드 칸으로 되돌려 놓음 = 취소

    const def = UNITS[d.key];
    if (!this.inZone('player', d.x, d.y)) {
      this.toast('내 진영(아래쪽)에만 놓을 수 있어요', '#ffb0b0', 30);
      SOUND.play(this, 'invalid');
      HAPTIC.buzz('invalid');
      return;
    }
    if (this.energy < def.cost) {
      this.toast('에너지가 부족해요', '#e9b0ff', 34);
      SOUND.play(this, 'invalid');
      HAPTIC.buzz('invalid');
      this.shakeCard(d.slot);
      return;
    }
    HAPTIC.buzz('deploy');
    this.deploy(d.key, d.x, d.y);
  }

  // 내 카드 내기. 혼자 하기는 바로 소환, 친구 대결은 js/duel.js 가 처리 (방장: 양쪽 같은 지연 뒤 소환 / 상대 폰: 방장에게 요청)
  deploy(key, x, y) {
    if (this.duel) return this.duel.localDeploy(key, x, y);
    if (this.spawnUnit(key, 'player', x, y)) {
      this.energy -= UNITS[key].cost;
    }
  }

  // 끄는 중인 카드의 놓을 수 있는지 표시를 매 프레임 갱신 (에너지가 차면 빨강 → 원래 색)
  refreshDrag() {
    if (this.drag) this.moveDrag(this.input.activePointer.id === this.drag.pointerId ? this.input.activePointer : { id: -1 });
  }

  // 에너지가 모자라 못 낸 카드를 좌우로 흔든다
  shakeCard(slot) {
    const card = this.cardViews[slot];
    if (!card) return;
    this.tweens.killTweensOf(card);
    card.x = card.homeX;
    this.tweens.add({ targets: card, x: card.homeX + 8, duration: 45, yoyo: true, repeat: 2, onComplete: () => { card.x = card.homeX; } });
  }

  // 끌던 카드를 소환 없이 제자리로 (판이 끝나는 순간 등)
  cancelDrag() {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    d.ghost.destroy();
    this.zoneHint.setVisible(false);
    const card = this.cardViews[d.slot];
    card.y = card.homeY;
  }

  inZone(team, x, y) {
    const z = team === 'player' ? CONFIG.LAYOUT.PLAYER_ZONE : CONFIG.LAYOUT.ENEMY_ZONE;
    return x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h;
  }

  // ---------------- 유닛 · 발사체 ----------------
  // 카드 한 장에 여러 마리가 나오는 유닛(count)의 자리: 놓은 곳을 가운데로 한 삼각형
  static spawnOffsets(def) {
    const n = def.count || 1;
    if (n === 1) return [{ x: 0, y: 0 }];
    const d = def.radius * 1.7;
    return Array.from({ length: n }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
      return { x: Math.cos(a) * d, y: Math.sin(a) * d };
    });
  }

  spawnUnit(key, team, x, y) {
    const def = UNITS[key];
    if (!def || this.phase !== 'playing' || !this.inZone(team, x, y)) return null;
    let first = null;
    for (const o of BattleScene.spawnOffsets(def)) {
      const u = new Unit(this, key, team, x + o.x, y + o.y);
      this.units.push(u);
      first = first || u;
    }
    this.stats[team].spawned += 1; // 카드 한 장 = 1번 소환
    this.landFx(x, y, def.radius * ((def.count || 1) > 1 ? 2.2 : 1));
    const deploySound = { scout: 'deploy_scout', griffon: 'deploy_griffon', giant: 'deploy_giant' }[key] || 'deploy';
    SOUND.play(this, deploySound, team === 'enemy' ? 0.6 : 1);
    return first;
  }

  // splash > 0 이면 맞은 자리 둘레의 적 모두에게 피해 (화염 마법사)
  // cosmetic = 모양만 (친구 대결 상대 폰: 피해는 방장 폰이 계산해서 알려 준다)
  fireProjectile(source, target, key, damage, speed, sx, sy, splash = 0, cosmetic = false) {
    const img = ART.place(this.add.image(sx, sy, key), key, 1, sy).setDepth(1500);
    this.projectiles.push({ img, key, target, damage, speed, splash, team: source.team, cosmetic });
    if (!cosmetic) this.netEvent('a', source, target);
    SOUND.play(this, { proj_arrow: 'arrow_shoot', proj_fireball: 'fire_cast', proj_ball: 'cannon_fire' }[key]);
  }

  updateProjectiles(dt) {
    for (const pr of this.projectiles) {
      if (!pr.target.alive) {
        // 범위 공격은 표적이 먼저 쓰러져도 마지막 자리에 떨어진다
        if (!pr.splash || !pr.last) {
          pr.done = true;
          continue;
        }
      } else {
        pr.last = { x: pr.target.x, y: pr.target.aimY, gx: pr.target.x, gy: pr.target.y };
      }
      const tx = pr.last.x;
      const ty = pr.last.y;
      const dx = tx - pr.img.x;
      const dy = ty - pr.img.y;
      const dist = Math.hypot(dx, dy);
      const step = pr.speed * dt;
      if (dist <= step + 6) {
        if (pr.cosmetic) {
          if (!pr.splash) SOUND.play(this, pr.key === 'proj_ball' ? 'cannon_hit' : 'arrow_hit');
        } else if (pr.splash) this.splashDamage(pr, pr.last.gx, pr.last.gy);
        else {
          pr.target.takeDamage(pr.damage);
          SOUND.play(this, pr.key === 'proj_ball' ? 'cannon_hit' : 'arrow_hit');
        }
        pr.done = true;
        continue;
      }
      pr.img.x += (dx / dist) * step;
      pr.img.y += (dy / dist) * step;
      pr.img.rotation = Math.atan2(dy, dx);
    }
    this.projectiles = this.projectiles.filter((pr) => {
      if (pr.done) pr.img.destroy();
      return !pr.done;
    });
  }

  // 범위 피해: (gx, gy) 땅 위치 둘레 splash 반지름 안의 적 유닛 모두 (하늘 유닛 포함). 맞은 표적이 탑이면 탑도.
  splashDamage(pr, gx, gy) {
    const enemyTeam = pr.team === 'player' ? 'enemy' : 'player';
    if (pr.target.alive && pr.target.isTower) pr.target.takeDamage(pr.damage);
    for (const u of this.units) {
      if (!u.alive || u.team !== enemyTeam) continue;
      if (Phaser.Math.Distance.Between(gx, gy, u.x, u.y) - u.radius <= pr.splash) u.takeDamage(pr.damage);
    }
    this.netEvent('x', gx, gy, pr.splash);
    this.splashFx(gx, gy, pr.splash);
  }

  splashFx(gx, gy, splash) {
    SOUND.play(this, 'fire_boom');
    this.impact(0.003, 90);
    this.ring(gx, gy, 0xff7b29, 20, splash * 2.4, 380, 1600);
    this.sparks(gx, gy, 10, [0xffd23f, 0xff7b29, 0xff4a2e], splash, 360, 1600);
  }

  // 친구 대결 방장 폰: 상대 폰에 보여 줄 일(공격, 피해, 쓰러짐, 합체, 범위 폭발)을 모은다. 혼자 하기에서는 아무것도 안 함
  netEvent(type, a, b, c) {
    if (this.duel && this.duel.event) this.duel.event(type, a, b, c);
  }

  // 겹친 유닛 밀어내기 + 같은 유닛끼리 닿으면 합체
  resolveContacts() {
    const us = this.units;
    for (let i = 0; i < us.length; i++) {
      for (let j = i + 1; j < us.length; j++) {
        const a = us[i];
        const b = us[j];
        if (!a.alive || !b.alive) continue;
        if (a.flying !== b.flying) continue; // 하늘 유닛과 땅 유닛은 서로 지나간다
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        const minD = a.radius + b.radius;
        if (d >= minD) continue;

        if (a.canMergeWith(b)) {
          this.mergeUnits(a, b);
          continue;
        }
        if (d < 0.01) {
          const ang = Math.random() * Math.PI * 2;
          dx = Math.cos(ang);
          dy = Math.sin(ang);
          d = 1;
        }
        const push = (minD - d) * 0.5;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }

    // 탑 안으로 파고들지 않게, 화면 밖으로 나가지 않게
    const L = CONFIG.LAYOUT;
    for (const u of us) {
      if (!u.alive) continue;
      for (const t of Object.values(this.towers)) {
        if (!t.alive) continue;
        const dx = u.x - t.x;
        const dy = u.y - t.y;
        const d = Math.hypot(dx, dy) || 0.01;
        const minD = u.radius + t.radius * 0.8;
        if (d < minD) {
          u.x = t.x + (dx / d) * minD;
          u.y = t.y + (dy / d) * minD;
        }
      }
      u.x = Phaser.Math.Clamp(u.x, 20, CONFIG.WIDTH - 20);
      u.y = Phaser.Math.Clamp(u.y, L.ARENA_TOP + 16, L.ARENA_BOTTOM - 16);
    }
  }

  mergeUnits(a, b) {
    // 진영 앞쪽(적 탑에 더 가까운) 유닛이 남는다
    const keep = a.team === 'player' ? (a.y <= b.y ? a : b) : (a.y >= b.y ? a : b);
    const gone = keep === a ? b : a;
    keep.absorb(gone);
    this.stats[keep.team].merges += 1;
    this.netEvent('m', keep, gone);
    this.mergeFx(keep.x, keep.y, keep.tier);
    SOUND.play(this, keep.tier >= CONFIG.MERGE.MAX_TIER ? 'merge_max' : 'merge');
    if (keep.team === 'player') HAPTIC.buzz('merge');
  }

  // ---------------- 연출 ----------------
  flash(sprite) {
    if (!sprite.active) return;
    sprite.setTintFill(0xffffff);
    this.time.delayedCall(70, () => {
      if (sprite.active) sprite.clearTint();
    });
  }

  showDamage(x, y, amount, team) {
    const big = amount >= 90; // 거인·합체 유닛의 큰 한 방은 크고 노랗게
    const t = this.add.text(x + Phaser.Math.Between(-10, 10), y, String(Math.round(amount)), {
      fontFamily: CONFIG.FONT, fontSize: big ? '34px' : '26px', fontStyle: 'bold',
      color: big ? '#ffd23f' : team === 'player' ? '#ffb4b4' : '#ffffff', stroke: '#1d1f33', strokeThickness: big ? 6 : 5,
    }).setOrigin(0.5).setDepth(2600);
    // 톡 튀어 올랐다가 올라가며 사라진다
    t.setScale(0.4);
    this.tweens.add({ targets: t, scale: big ? 1.25 : 1.05, duration: 120, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, scale: 1, delay: 120, duration: 140 });
    this.tweens.add({
      targets: t, y: y - (big ? 60 : 46), alpha: 0, delay: 120, duration: 600, ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  sparks(x, y, count, colors, spread, duration, depth = 2500) {
    for (let i = 0; i < count; i++) {
      const s = this.add.image(x, y, 'fx_spark').setDepth(depth).setTint(Phaser.Utils.Array.GetRandom(colors));
      s.setScale(Phaser.Math.FloatBetween(0.5, 1.4));
      const ang = Math.random() * Math.PI * 2;
      const dist = spread * Phaser.Math.FloatBetween(0.4, 1);
      this.tweens.add({
        targets: s,
        x: x + Math.cos(ang) * dist,
        y: y + Math.sin(ang) * dist,
        alpha: 0,
        scale: 0.1,
        duration: duration * Phaser.Math.FloatBetween(0.7, 1.2),
        ease: 'Cubic.easeOut',
        onComplete: () => s.destroy(),
      });
    }
  }

  ring(x, y, color, fromSize, toSize, duration, depth = 2500) {
    const r = this.add.image(x, y, 'fx_ring').setDepth(depth).setTint(color);
    r.setDisplaySize(fromSize, fromSize);
    const s = toSize / 128;
    this.tweens.add({ targets: r, scale: s, alpha: 0, duration, ease: 'Cubic.easeOut', onComplete: () => r.destroy() });
  }

  // 유닛이 땅에 내려앉을 때: 고리 + 흙먼지 (무작위를 쓰지 않는다 → 고정 씨앗 대전 결과에 영향 없음)
  // 유닛 그림이 위에서 떨어져 땅에 닿는 순간(약 0.21초 뒤)에 맞춘다 (Unit.spawnFx)
  landFx(x, y, r) {
    this.time.delayedCall(210, () => this.landFxNow(x, y, r));
  }

  landFxNow(x, y, r) {
    this.ring(x, y, 0xfff1c9, r * 1.2, r * 4.2, 320, 900);
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.3;
      const p = this.add.image(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.35, 'fx_spark')
        .setDepth(y - 1).setTint(i % 2 ? 0xc9b48a : 0xe8dcc0).setAlpha(0.85).setScale(0.9);
      this.tweens.add({
        targets: p,
        x: x + Math.cos(a) * r * 1.9,
        y: y + Math.sin(a) * r * 0.9 - 6,
        alpha: 0,
        scale: 0.25,
        duration: 380,
        ease: 'Cubic.easeOut',
        onComplete: () => p.destroy(),
      });
    }
  }

  // 거인의 걸음·내려찍기: 발밑 작은 먼지 (무작위 없음)
  stepDust(x, y, r) {
    const n = 4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.4;
      const p = this.add.image(x + Math.cos(a) * r * 0.3, y, 'fx_spark')
        .setDepth(y - 2).setTint(i % 2 ? 0xc9b48a : 0xe8dcc0).setAlpha(0.7).setScale(0.7);
      this.tweens.add({
        targets: p,
        x: x + Math.cos(a) * r * 1.1,
        y: y + Math.sin(a) * r * 0.35 - 4,
        alpha: 0,
        scale: 0.2,
        duration: 300,
        ease: 'Cubic.easeOut',
        onComplete: () => p.destroy(),
      });
    }
  }

  // 큰 한 방: 화면이 짧게 흔들린다 (화면 효과라 전투 계산에는 영향 없음)
  impact(intensity = 0.004, ms = 110) {
    this.cameras.main.shake(ms, intensity);
  }

  puff(x, y, color) {
    this.sparks(x, y, 8, [color, 0xffffff], 40, 300);
  }

  mergeFx(x, y, tier) {
    this.ring(x, y, 0xffe066, 30, 160, 420);
    this.sparks(x, y, 14, [0xffe066, 0xffffff], 70, 450);
    const t = this.add.text(x, y - 50, `합체! ${'★'.repeat(tier)}`, {
      fontFamily: CONFIG.FONT, fontSize: '32px', fontStyle: 'bold', color: '#ffe066', stroke: '#1d1f33', strokeThickness: 6,
    }).setOrigin(0.5).setDepth(2700);
    this.tweens.add({ targets: t, y: y - 100, alpha: 0, duration: 900, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  explode(x, y) {
    this.cameras.main.shake(550, 0.018);
    this.cameras.main.flash(160, 255, 240, 200);
    this.ring(x, y, 0xffffff, 40, 300, 500, 2800);
    this.ring(x, y, 0xffa53b, 20, 220, 650, 2800);
    this.sparks(x, y, 30, [0xffd23f, 0xff7b29, 0xff4a2e, 0x8a8a96], 190, 800, 2800);
    this.time.delayedCall(180, () => this.sparks(x, y - 30, 16, [0xffd23f, 0xffffff], 120, 600, 2800));
  }

  toast(msg, color = '#ffffff', size = 34) {
    if (this.toastText) this.toastText.destroy();
    const t = this.add.text(CONFIG.WIDTH / 2, CONFIG.LAYOUT.RIVER_Y, msg, {
      fontFamily: CONFIG.FONT, fontSize: size + 'px', fontStyle: 'bold', color, stroke: '#1d1f33', strokeThickness: 7,
    }).setOrigin(0.5).setDepth(4000);
    this.toastText = t;
    t.setScale(0.6);
    this.tweens.add({ targets: t, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, alpha: 0, delay: 900, duration: 400, onComplete: () => t.destroy() });
  }

  // ---------------- 승패 ----------------
  onTowerDestroyed(tower) {
    tower.crumble();
    this.explode(tower.x, tower.y + tower.look.boomY);
    SOUND.play(this, 'tower_down');
    HAPTIC.buzz('tower');
    if (this.phase === 'playing') {
      this.endMatch(tower.team === 'enemy' ? 'win' : 'lose', 'tower');
    }
  }

  endMatch(result, reason) {
    this.phase = 'ending';
    SOUND.stopMusic(this);
    this.cancelDrag(); // 끌던 카드는 놓지 않고 취소 (손을 떼도 아무 일 없음)
    const data = {
      result,
      reason,
      playerHp: Math.ceil(this.towers.player.hp),
      enemyHp: Math.ceil(this.towers.enemy.hp),
      stats: this.stats,
      deck: this.deck,
      enemyDeck: this.enemyDeck,
      levelKey: this.levelKey,
      practice: this.practice,
      ranked: this.ranked,
    };
    // 혼자 하기 "전투": 트로피·골드·카드 열림을 저장하고, 결과 화면이 연출에 쓸 값을 받는다
    if (this.ranked && result !== 'void') data.reward = PROGRESS.addMatch(result);
    this.lastResult = data;
    if (this.duel) {
      data.duel = true;
      // 친구별 전적 (각자 자기 폰에 자기 기준으로 적는다. 무효는 안 적음)
      if (result !== 'void') PROFILE.addResult(NET.oppId, NET.oppName, result);
    }
    if (this.duel && this.duel.onEnd) this.duel.onEnd(data); // 방장: 상대 폰에 결과 알리기
    if (reason === 'time') this.toast('시간 종료!', '#ffffff', 56);
    if (result === 'void') this.toast(reason === 'left' ? `${PROFILE.josa(DUEL.oppLabel(), '이', '가')} 나갔어요` : '연결이 끊겼어요', '#ffb0b0', 50);
    this.time.delayedCall(1500, () => {
      this.scene.pause();
      this.scene.launch('Result', data);
    });
  }

  // ---------------- 매 프레임 ----------------
  update(time, delta) {
    // 친구 대결: 상대 폰은 여기서 그리기만 하고 끝, 방장 폰은 연결이 끊겼거나 한쪽이 화면을 나갔으면 멈춤
    if (this.duel && !this.duel.beforeUpdate(delta)) {
      this.updateHud();
      return;
    }
    if (this.held) {
      this.updateHud();
      return;
    }
    let dt = Math.min(delta, 50) / 1000 * this.speed;
    if (this.phase === 'ending') dt *= 0.25; // 끝날 때 슬로 모션

    if (this.phase === 'playing') {
      this.timeLeft -= dt;
      // 남은 10초: 1초마다 째깍
      const sec = Math.ceil(this.timeLeft);
      if (sec <= 10 && sec > 0 && sec !== this.lastTick) {
        this.lastTick = sec;
        SOUND.play(this, 'tick');
      }
      this.energy = Math.min(CONFIG.ENERGY_MAX, this.energy + CONFIG.ENERGY_PER_SECOND * dt);
      this.ai.update(dt);
      this.refreshDrag();
    }

    if (this.phase !== 'intro') {
      for (const u of this.units) u.update(dt);
      this.resolveContacts();
      for (const t of Object.values(this.towers)) t.update(dt);
      this.updateProjectiles(dt);
      this.units = this.units.filter((u) => u.alive);
    }

    if (this.phase === 'playing' && this.timeLeft <= 0) {
      this.timeLeft = 0;
      const p = this.towers.player.hp;
      const e = this.towers.enemy.hp;
      this.endMatch(p > e ? 'win' : p < e ? 'lose' : 'draw', 'time');
    }
    if (this.duel) this.duel.afterUpdate(delta);
    this.updateHud();
  }

  // ---------------- 테스트 도우미 (?debug=1) ----------------
  setupDebug() {
    this.add.text(10, CONFIG.LAYOUT.ARENA_TOP + 8, 'DEBUG  E:에너지  T:-30초  1/2/4:배속', {
      fontFamily: CONFIG.FONT, fontSize: '18px', color: '#ffff66', backgroundColor: '#000000aa',
    }).setDepth(5000);
    const kb = this.input.keyboard;
    kb.on('keydown-E', () => { this.energy = CONFIG.ENERGY_MAX; });
    kb.on('keydown-T', () => { this.timeLeft = Math.max(0.1, this.timeLeft - 30); });
    kb.on('keydown-ONE', () => this.setSpeed(1));
    kb.on('keydown-TWO', () => this.setSpeed(2));
    kb.on('keydown-FOUR', () => this.setSpeed(4));
  }

  setSpeed(n) {
    this.speed = n;
    this.tweens.timeScale = n;
    this.time.timeScale = n;
  }
}
