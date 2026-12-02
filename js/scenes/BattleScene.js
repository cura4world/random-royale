// 전투 화면: 한쪽 탑 3개(본진 1 + 날개 2), 강과 다리 2개, 에너지 바, 카드, 유닛 전투, 합체, 타이머·연장전.
//   승리: 본진 탑을 깨면 바로. 시간이 끝나면 깬 탑 수, 같으면 연장전 1분(먼저 탑 하나), 그래도 같으면 무승부.
//   에너지: 남은 30초와 연장전은 2배로 찬다.
//   화면: 전장(720 x 1040) + 위 칸 + 아래 칸을 한 세계로 놓고, 카메라 배율로 폰 화면에 맞춘다 (layoutView).
//   mode 'solo'  혼자 하기 (상대는 컴퓨터 EnemyAI)
//   mode 'host'  친구 대결의 방장 폰: 전투를 계산하고, 상대(위쪽 편)는 친구 폰의 입력으로 움직인다 (js/duel.js)
//   mode 'guest' 친구 대결의 상대 폰: 계산하지 않고 방장 폰이 보내 주는 상태를 그린다 (자기 진영이 아래로 보이게 뒤집어서)
class BattleScene extends Phaser.Scene {
  constructor(key = 'Battle') {
    super(key);
  }

  // 감정 표현 4가지 (번호로 주고받는다: 0 엄지 · 1 웃음 · 2 화남 · 3 박수)
  static get EMOTES() { return ['👍', '😆', '😠', '👏']; }

  init(data) {
    this.mode = data.mode || 'solo';
    this.duel = null;
    this.held = false;    // 혼자 하기에서 "정말 나갈까요?" 창이 떠 있는 동안 멈춤
    this.leaveBox = null;
    this.levelKey = data.levelKey && CONFIG.AI.LEVELS[data.levelKey] ? data.levelKey : SETTINGS.level();
    this.practice = !!data.practice; // 연습: 트로피가 바뀌지 않는 판
    this.tutorial = this.mode === 'solo' && !!data.tutorial; // 첫 판 길잡이 (RR-15, js/tutorial.js)
    this.guide = null;
    // 로비 "전투"로 시작한 혼자 하기 판만 트로피·골드가 바뀐다 (연습·친구 대결·자동 대전 도구는 그대로)
    this.ranked = this.mode === 'solo' && !this.practice && !!data.ranked;
    this.deck = data.deck || EnemyAI.buildDeck('easy');
    // 컴퓨터 덱: 카드 고르기 화면에서 만든 것(상대 덱 공개)을 받고, 없으면 같은 규칙으로 만든다
    this.enemyDeck = data.enemyDeck || EnemyAI.buildDeck(this.levelKey);
    // 카드 레벨 (혼자 하기만): { player: {카드: 레벨}, enemy: 숫자 }. 없으면 모두 레벨 1 (친구 대결·자동 대전)
    this.levels = data.levels || null;
    this.units = [];
    this.projectiles = [];
    this.spells = [];     // 진행 중인 주문 (RR-14)
    this.energy = CONFIG.ENERGY_START;
    this.timeLeft = CONFIG.MATCH_SECONDS;
    this.phase = 'intro'; // intro(VS·3·2·1) → playing → ending → (결과 화면)
    this.overtime = false; // 연장전 중인가
    this.hudState = '';    // 위 칸 시간 상자 모양 (보통 / 에너지 2배 / 연장전)
    this.emotePicker = null;
    this.emoteBubble = null;
    this.emoteBtn = null;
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
    const L = CONFIG.LAYOUT;
    this.layoutView(); // 카메라 배율·위치: 전장 + 위 칸 + 아래 칸이 폰 화면에 꼭 맞게

    // 경기장 (혼자 하기는 지금 아레나의 배경, 친구 대결은 아레나 1 배경) + 다리 2개
    const bgKey = this.mode === 'solo' ? ART.arenaBg(this, PROGRESS.arena().n) : 'arena_bg';
    this.drawField(bgKey);

    // 카드를 끄는 동안 보이는 "놓을 수 있는 곳" 표시
    const z = L.PLAYER_ZONE;
    this.zoneHint = this.add.graphics().setDepth(5).setVisible(false);
    this.zoneHint.fillStyle(0xffffff, 0.14);
    this.zoneHint.fillRoundedRect(z.x, z.y, z.w, z.h, 16);
    this.zoneHint.lineStyle(4, 0xffffff, 0.6);
    this.zoneHint.strokeRoundedRect(z.x, z.y, z.w, z.h, 16);

    // 탑 6개: towers.player / towers.enemy = [본진, 왼쪽 날개, 오른쪽 날개]
    this.towers = { player: [], enemy: [] };
    for (const team of ['player', 'enemy']) {
      L.TOWERS[team].forEach((spec, i) => this.towers[team].push(new Tower(this, team, i, spec)));
    }
    this.towerList = [...this.towers.player, ...this.towers.enemy];

    // 내 카드 순환: 덱 8장을 섞어 손 4장 + 다음 카드 (친구 대결도 각자 자기 폰에서)
    this.cycle = new CardCycle(this.deck);
    this.createTopBar();
    this.createBottomPanel();
    this.setupDragInput();

    if (this.mode === 'solo') this.ai = new EnemyAI(this, this.enemyDeck, this.levelKey);
    else DUEL.attach(this); // 친구 대결: this.duel (방장이면 this.ai 자리에 친구 쪽 에너지)
    if (this.tutorial) {
      // 길잡이 판: 아주 약한 컴퓨터 + 단계 안내 (친구 대결에는 없음)
      this.ai = new TUTORIAL.TutorialAI(this);
      this.guide = new TUTORIAL.Guide(this);
    }
    TUTORIAL.spellTip(this); // 덱에 주문이 있는 첫 혼자 하기 판: "주문은 어디든" 말풍선 한 번
    this.setSpeed(1); // 다시 시작할 때 이전 배속이 남지 않게

    if (CONFIG.DEBUG) this.setupDebug();

    this.lastTick = null;
    SOUND.ensureMusic(this);
    SOUND.music(this, 'music_battle');
    fadeInScene(this, 200);
    this.startIntro();
  }

  // ---------------- 화면 배치 ----------------
  // 세계 좌표: 전장 y 0~1040, 위 칸은 그 위(음수), 아래 칸은 그 아래. 폭 720.
  //   필요한 세로 = 위 칸 최소 + 전장 + 아래 칸 최소. 화면이 그보다 짧으면 배율을 줄이고(양옆이 넓게 보임),
  //   길면 배율 1 그대로 남는 세로를 위 칸 40% · 아래 칸 60% 로 나눈다. 노치·홈 막대 안쪽에 글자·버튼.
  layoutView() {
    const L = CONFIG.LAYOUT;
    const FIELD = L.ARENA_BOTTOM - L.ARENA_TOP;
    const MIN_HUD = 118;
    const MIN_PANEL = 292;
    const safeH = SCREEN.SAFE_BOTTOM - SCREEN.SAFE_TOP;
    const need = MIN_HUD + FIELD + MIN_PANEL;
    const z = Math.min(1, safeH / need);
    const extra = Math.max(0, safeH / z - need);
    const hudH = MIN_HUD + Math.round(extra * 0.4);
    const panelH = MIN_PANEL + Math.round(extra * 0.6);
    const safeTop = L.ARENA_TOP - hudH;
    const safeBottom = L.ARENA_BOTTOM + panelH;
    const top = safeTop - SCREEN.insetTop / z;
    const bottom = safeBottom + SCREEN.insetBottom / z;
    const cam = this.cameras.main;
    cam.setZoom(z);
    cam.centerOn(CONFIG.WIDTH / 2, (top + bottom) / 2);
    const halfW = CONFIG.WIDTH / 2 / z;
    this.view = { z, top, bottom, safeTop, safeBottom, hudH, panelH, left: CONFIG.WIDTH / 2 - halfW - 2, right: CONFIG.WIDTH / 2 + halfW + 2 };
  }

  // 경기장 그림(세로를 전장에 맞추고 남는 양옆은 화면 밖이나 옆 띠로) + 하늘 + 다리 2개
  drawField(bgKey) {
    const L = CONFIG.LAYOUT;
    const v = this.view;
    const FIELD = L.ARENA_BOTTOM - L.ARENA_TOP;
    // 뒤: 하늘 (화면이 짧아 양옆이 보일 때)
    this.add.rectangle(v.left, v.top, v.right - v.left, v.bottom - v.top, 0x6fb3e6).setOrigin(0).setDepth(-30);
    const img = this.add.image(CONFIG.WIDTH / 2, L.ARENA_TOP + FIELD / 2, bgKey).setDepth(-10);
    img.setScale(Math.max(FIELD / img.height, CONFIG.WIDTH / img.width));
    // 살아 있는 배경 (연출만, 무작위 없음): 강물 반짝임 · 화면이 짧아 보이는 양옆 하늘에 구름
    riverSparkles(this, { xs: [60, 270, 360, 450, 660, 120, 600], y: L.RIVER_Y, depth: -8, spread: 12 });
    if (v.left < -10) {
      driftClouds(this, { x0: v.left - 60, x1: -10, ys: [180, 520, 860], scales: [0.5, 0.4, 0.45], speed: 8, alpha: 0.7, depth: -25 });
      driftClouds(this, { x0: CONFIG.WIDTH + 10, x1: v.right + 60, ys: [320, 700], scales: [0.45, 0.5], speed: 8, alpha: 0.7, depth: -25 });
    }
    // 다리: 배경 그림에 다리가 그려져 있으면(RR-13 새 배경 3장 모두) 코드 다리는 그리지 않는다.
    //   그림이 없어 도형 배경일 때만 나무 판자 + 난간을 강물 위에 그린다.
    if (!ART.isShape(bgKey)) return;
    const g = this.add.graphics().setDepth(-5);
    const R = L.RIVER_Y;
    const h = L.RIVER_HALF + 16;
    for (const bx of L.BRIDGES) {
      const w = L.BRIDGE_HALF;
      g.fillStyle(0x000000, 0.22);
      g.fillRoundedRect(bx - w + 4, R - h + 6, w * 2, h * 2, 8);
      g.fillStyle(0x9b6b3d, 1);
      g.fillRoundedRect(bx - w, R - h, w * 2, h * 2, 8);
      g.lineStyle(3, 0x6e4724, 1);
      for (let yy = R - h + 9; yy < R + h - 4; yy += 9) g.lineBetween(bx - w + 4, yy, bx + w - 4, yy);
      g.fillStyle(0xc49a62, 1);
      g.fillRect(bx - w - 3, R - h - 4, 8, h * 2 + 8);
      g.fillRect(bx + w - 5, R - h - 4, 8, h * 2 + 8);
      g.lineStyle(4, 0x1d1f33, 1);
      g.strokeRoundedRect(bx - w, R - h, w * 2, h * 2, 8);
    }
  }

  // 깬 탑 수: team 이 깬 상대 탑 (본진을 깨면 3)
  brokeBy(team) {
    const foe = this.towers[team === 'player' ? 'enemy' : 'player'];
    if (!foe[0].alive) return 3;
    return foe.filter((t) => !t.alive).length;
  }

  // 에너지가 차는 배율: 남은 30초와 연장전은 2배
  energyRate() {
    if (this.tutorial) return 2; // 길잡이 판은 기다리지 않게 늘 2배
    return this.overtime || this.timeLeft <= CONFIG.DOUBLE_ENERGY_AT ? 2 : 1;
  }

  // 본진 탑이 깨어날 때 (공격 시작)
  towerWakeFx(t) {
    this.ring(t.x, t.y - 40, 0xffd23f, 30, 220, 420, 2500);
    const txt = this.add.text(t.x, t.y - 110, '깨어났다!', {
      fontFamily: CONFIG.FONT, fontSize: '28px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 6,
    }).setOrigin(0.5).setDepth(2700);
    this.tweens.add({ targets: txt, y: txt.y - 40, alpha: 0, duration: 1100, ease: 'Cubic.easeOut', onComplete: () => txt.destroy() });
    SOUND.play(this, 'tower_wake');
  }

  // ---------------- 감정 표현 (RR-12) ----------------
  // 친구 대결: 위 칸 말풍선 단추 → 4개 중 하나 → 내 화면과 친구 화면 모두 "보낸 사람 쪽" 본진 탑 옆에 1.5초 말풍선.
  //   3초에 한 번까지. 설정 "상대 감정 표현 숨기기"를 켜면 친구가 보낸 것은 안 보인다.
  // 혼자 하기: 컴퓨터가 탑을 깨거나 잃거나 이길 때 정해진 반응 (무작위 없음 → 고정 씨앗 자동 대전과 상관없음)
  createEmoteButton(x, y) {
    const D = 3005;
    const c = this.add.container(x, y).setDepth(D);
    const g = this.add.graphics();
    g.fillStyle(0x0b0e1a, 0.95);
    g.fillCircle(0, 0, 26);
    g.lineStyle(3, 0xffd23f, 0.85);
    g.strokeCircle(0, 0, 26);
    const t = this.add.text(0, 1, '😆', { fontSize: '28px', padding: { x: 8, y: 6 } }).setOrigin(0.5);
    const hit = this.add.circle(0, 0, 30, 0x000000, 0).setInteractive({ useHandCursor: true });
    c.add([g, t, hit]);
    this.emoteBtn = c;
    this.emoteReadyAt = 0;
    hit.on('pointerup', () => this.toggleEmotePicker());
  }

  toggleEmotePicker() {
    if (this.emotePicker) { this.emotePicker.destroy(); this.emotePicker = null; return; }
    if (performance.now() < this.emoteReadyAt || this.phase === 'ending') return;
    SOUND.play(this, 'ui_soft');
    const b = this.emoteBtn;
    const c = this.add.container(b.x, b.y + 70).setDepth(3600);
    const w = 4 * 70 + 16;
    const g = this.add.graphics();
    drawPanel(g, -w + 30, -36, w, 72, { r: 20, gold: null, shadow: 0.3 });
    c.add(g);
    BattleScene.EMOTES.forEach((e, i) => {
      const x = -w + 30 + 16 + 35 + i * 70;
      const t = this.add.text(x, 0, e, { fontSize: '40px', padding: { x: 8, y: 6 } }).setOrigin(0.5);
      const hit = this.add.circle(x, 0, 32, 0x000000, 0).setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => this.sendEmote(i));
      c.add([t, hit]);
    });
    c.setScale(0.6).setAlpha(0);
    this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 140, ease: 'Back.easeOut' });
    this.emotePicker = c;
  }

  sendEmote(i) {
    if (this.emotePicker) { this.emotePicker.destroy(); this.emotePicker = null; }
    if (performance.now() < this.emoteReadyAt) return;
    this.emoteReadyAt = performance.now() + 3000;
    this.showEmote('player', i);
    if (this.duel) NET.send({ t: 'emo', e: i });
    // 단추를 3초 동안 흐리게
    this.emoteBtn.setAlpha(0.4);
    this.time.delayedCall(3000, () => { if (this.emoteBtn && this.emoteBtn.active) this.emoteBtn.setAlpha(1); });
  }

  // team 쪽 본진 탑 옆에 말풍선 (player = 내 쪽 아래, enemy = 상대 쪽 위)
  showEmote(team, i) {
    const e = BattleScene.EMOTES[i];
    if (!e) return;
    if (team === 'enemy' && SETTINGS.get('hideEmotes', false)) return;
    const t0 = this.towers[team][0];
    const x = t0.x + (team === 'player' ? 120 : -120);
    const y = team === 'player' ? t0.y - 120 : t0.y + 110;
    if (this.emoteBubble && this.emoteBubble[team]) { this.emoteBubble[team].destroy(); }
    this.emoteBubble = this.emoteBubble || {};
    const c = this.add.container(x, y).setDepth(3400);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3);
    g.fillRoundedRect(-46, -40, 92, 80, 26);
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(-48, -46, 96, 80, 26);
    // 꼬리 (탑 쪽)
    const tx = team === 'player' ? -30 : 30;
    const ty = team === 'player' ? 30 : -42;
    g.fillTriangle(tx - 10, ty, tx + 10, ty, tx + (team === 'player' ? -16 : 16), ty + (team === 'player' ? 22 : -22));
    g.lineStyle(4, 0x1d1f33, 1);
    g.strokeRoundedRect(-48, -46, 96, 80, 26);
    const t = this.add.text(0, -6, e, { fontSize: '46px', padding: { x: 8, y: 6 } }).setOrigin(0.5);
    c.add([g, t]);
    c.setScale(0.3);
    this.tweens.add({ targets: c, scale: 1, duration: 200, ease: 'Back.easeOut' });
    this.tweens.add({ targets: c, alpha: 0, y: y - 16, delay: 1500, duration: 260, onComplete: () => c.destroy() });
    this.emoteBubble[team] = c;
    SOUND.play(this, 'ui_soft', team === 'enemy' ? 0.7 : 1);
  }

  // 혼자 하기: 컴퓨터의 반응 (정해진 규칙)
  aiReact(kind) {
    if (this.mode !== 'solo') return;
    const pick = { brokeMine: 1, lostTower: 2, win: 3, lose: 0 }[kind];
    if (pick === undefined) return;
    this.time.delayedCall(450, () => { if (this.sys.isActive()) this.showEmote('enemy', pick); });
  }

  // ---------------- 전투 시작 연출: 두 덱 VS → 3·2·1 → 시작! (약 3초) ----------------
  // 이 동안은 시간·에너지·컴퓨터가 멈춰 있다. 친구 폰은 '1' 뒤에 방장이 시작할 때 함께 시작한다.
  startIntro() {
    const { WIDTH, HEIGHT } = CONFIG;
    const L = CONFIG.LAYOUT;
    const add = (o) => { this.introObjs.push(o); return o; };
    const v = this.view;
    const dim = add(this.add.rectangle(v.left, v.top, v.right - v.left, v.bottom - v.top, 0x0b0e1a, 0.62).setOrigin(0).setDepth(4600));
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
      deck.forEach((key, i) => c.add(createCardView(this, -273 + i * 78, 26, key, 70)));
      this.tweens.add({ targets: c, x: WIDTH / 2, duration: 380, ease: 'Back.easeOut' });
      return c;
    };
    const top = band(L.RIVER_Y - 240, oppName, this.enemyDeck, CONFIG.COLORS.enemy, -WIDTH);
    const bottom = band(L.RIVER_Y + 240, myName, this.deck, CONFIG.COLORS.player, WIDTH * 2);
    if (this.mode !== 'solo') {
      add(this.add.text(WIDTH / 2, L.RIVER_Y + 96, '친구 대결은 모든 카드가 같은 레벨이에요', {
        fontFamily: CONFIG.FONT, fontSize: '24px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 5,
      }).setOrigin(0.5).setDepth(4620));
    } else if (this.levels) {
      add(this.add.text(WIDTH / 2, L.RIVER_Y + 96, `컴퓨터 카드 레벨 ${this.levels.enemy}`, {
        fontFamily: CONFIG.FONT, fontSize: '24px', fontStyle: 'bold', color: '#ffd98a', stroke: '#1d1f33', strokeThickness: 5,
      }).setOrigin(0.5).setDepth(4620));
    }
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
    if (this.guide) this.time.delayedCall(700, () => this.guide && this.guide.start());
    const cam = this.cameras.main;
    cam.setZoom(this.view.z * 1.04);
    this.tweens.add({ targets: cam, zoom: this.view.z, duration: 260, ease: 'Quad.easeOut' });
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
    const v = this.view;
    const T = v.safeTop;
    const bottom = L.ARENA_TOP;
    const avail = bottom - T;                    // 안전 영역 안의 위 칸 높이 (118 이상)
    const rows = avail >= 150 ? 3 : avail >= 104 ? 2 : 1;
    const hudH = rows === 3 ? 140 : rows === 2 ? Math.min(avail, 110) : avail;
    const hudBottom = T + hudH;
    const D = 3000;

    // 장식: 하늘과 구름 (HUD 와 경기장 사이가 비면)
    if (bottom - hudBottom > 6) this.drawSkyDecor(hudBottom - 20, bottom);
    // HUD 판 (화면 맨 위부터, 양옆 끝까지)
    const g = this.add.graphics().setDepth(D);
    g.fillStyle(0x161a33, 1);
    g.fillRect(v.left, v.top, v.right - v.left, hudBottom - v.top);
    g.fillStyle(0x232a55, 1);
    g.fillRect(v.left, hudBottom - 6, v.right - v.left, 6);
    g.fillStyle(0x0b0e1a, 1);
    g.fillRect(v.left, hudBottom, v.right - v.left, 3);
    // 섬 가장자리 (경기장 위 끝의 바위 턱)
    this.drawLedge(bottom, -1);

    // 오른쪽: 남은 시간 상자
    const boxW = 158;
    const boxH = Math.max(58, Math.min(hudH - 14, 104));
    const boxX = WIDTH - 12 - boxW;
    const boxY = T + (hudH - boxH) / 2;
    this.timerBox = { x: boxX, y: boxY, w: boxW, h: boxH, g: this.add.graphics().setDepth(D + 1) };
    this.drawTimerBox(0xffd23f);
    this.timerLabel = this.add.text(boxX + boxW / 2, boxY + 17, '남은 시간', {
      fontFamily: CONFIG.FONT, fontSize: '19px', fontStyle: 'bold', color: '#ffd23f',
    }).setOrigin(0.5).setDepth(D + 2);
    this.timerText = this.add.text(boxX + boxW / 2, boxY + boxH / 2 + 2, '2:00', {
      fontFamily: CONFIG.FONT, fontSize: '44px', fontStyle: 'bold', color: '#ffffff', stroke: '#0b0e1a', strokeThickness: 6,
    }).setOrigin(0.5).setDepth(D + 2);
    // 깬 탑 수 (나 : 상대) — 시간 상자 아래쪽
    this.scoreText = this.add.text(boxX + boxW / 2, boxY + boxH - 15, '', {
      fontFamily: CONFIG.FONT, fontSize: '19px', fontStyle: 'bold', color: '#c9cfe8',
    }).setOrigin(0.5).setDepth(D + 2);

    // 왼쪽: 상대 이름 · 한 줄 정보 · 덱
    const name = this.mode === 'solo' ? `컴퓨터 · ${CONFIG.AI.LEVELS[this.levelKey].label}` : DUEL.oppLabel();
    let info;
    if (this.mode !== 'solo') info = `전적 ${PROFILE.recordText(NET.oppId)}`;
    else if (this.ranked) info = `🏆 이기면 +${CONFIG.REWARDS.win.trophies}`;
    else info = this.practice ? '연습 · 트로피 그대로' : '트로피 그대로';
    const leftW = boxX - 24 - 20 - 64 - (this.mode !== 'solo' ? 60 : 0); // 소리 버튼(·감정 표현 단추) 자리를 뺀 왼쪽 폭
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
      // 2줄 배치: 정보 글자는 이름 뒤에 작게
      const it = this.add.text(20 + nameText.displayWidth + 14, nameY + 2, info, {
        fontFamily: CONFIG.FONT, fontSize: '18px', fontStyle: 'bold', color: '#ffd98a',
      }).setOrigin(0, 0.5).setDepth(D + 1);
      const room = leftW - nameText.displayWidth - 14;
      if (it.width > room) it.setScale(Math.max(0.4, room / it.width));
      if (room < 60) it.setVisible(false);
    } else {
      deckY = nameY;
      deckX0 = 20 + nameText.displayWidth + 30;
    }
    // 상대 덱 8장 (작은 얼굴 한 줄) — 상대가 무엇을 낼 수 있는지 보면서 작전을 세운다
    const r = Math.min(rows === 1 ? 15 : 17, Math.floor((leftW - deckX0 + 24) / this.enemyDeck.length / 2) - 2);
    this.enemyDeck.forEach((key, i) => {
      const x = deckX0 - 20 + r + i * (r * 2 + 4);
      this.add.circle(x, deckY, r, 0x2a2f55).setStrokeStyle(3, 0xef4444, 0.9).setDepth(D + 1);
      const img = this.add.image(x, deckY, UNITS[key].art).setDepth(D + 2);
      ART.faceCrop(img, key);
      img.setScale((r * 1.5) / img.frame.realHeight / ART.faceSide(img, key));
      this.faceCenter(img, x, deckY);
    });

    // 소리 버튼 · 난이도(혼자) 또는 연결 상태(친구 대결)
    const midY = rows === 1 ? T + avail / 2 : T + hudH / 2;
    SOUND.addMuteButton(this, boxX - 34, rows === 1 ? midY : boxY + 24, D + 2).setFontSize(30);
    if (this.mode !== 'solo') this.createEmoteButton(boxX - 96, rows === 1 ? midY : boxY + 28);
    const soloLabel = this.practice ? '연습' : '';
    this.topRightText = this.add.text(boxX - 14, rows === 1 ? midY : boxY + boxH - 14, this.mode === 'solo' ? soloLabel : '', {
      fontFamily: CONFIG.FONT, fontSize: '19px', color: '#8a93b8', align: 'right',
    }).setOrigin(1, rows === 1 ? 0.5 : 1).setDepth(D + 2);
    if (rows === 1) this.topRightText.setX(boxX - 60);
  }

  // 시간 상자 테두리 (보통 금색 · 에너지 2배 보라 · 연장전 빨강)
  drawTimerBox(color) {
    const b = this.timerBox;
    b.g.clear();
    b.g.fillStyle(0x0b0e1a, 0.95);
    b.g.fillRoundedRect(b.x, b.y, b.w, b.h, 16);
    b.g.lineStyle(3, color, 0.9);
    b.g.strokeRoundedRect(b.x, b.y, b.w, b.h, 16);
  }

  // 위 칸 아래쪽의 하늘·구름 (경기장 섬이 하늘에 떠 있는 느낌). 무작위 없이 늘 같은 자리
  drawSkyDecor(y0, y1) {
    const { WIDTH } = CONFIG;
    const g = this.add.graphics().setDepth(-20);
    const h = y1 - y0;
    const steps = 8;
    for (let i = 0; i < steps; i++) {
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.ValueToColor(0x2b4c8f), Phaser.Display.Color.ValueToColor(0x7cc0ee), steps - 1, i);
      g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b), 1);
      g.fillRect(this.view.left, y0 + (h * i) / steps, this.view.right - this.view.left, h / steps + 1);
    }
    // 흐르는 구름 (앞쪽, 천천히) + 아래 정지 구름
    if (h > 40) driftClouds(this, { x0: this.view.left - 80, x1: this.view.right + 80, ys: [y0 + h * 0.35, y0 + h * 0.6], scales: [0.5, 0.65], speed: 9, alpha: 0.9, depth: -19 });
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
    const x0 = Math.min(0, this.view.left);
    const span = Math.max(WIDTH, this.view.right) - x0;
    for (let i = 0; i <= n; i++) {
      const x = x0 + (span * i) / n;
      const bump = [5, 9, 4, 11, 6, 8, 3, 10][i % 8];
      pts.push(new Phaser.Geom.Point(x, y + dir * -bump));
    }
    pts.push(new Phaser.Geom.Point(x0 + span, y + dir * 18), new Phaser.Geom.Point(x0, y + dir * 18));
    g.fillStyle(0x6b5a48, 1);
    g.fillPoints(pts, true);
    g.lineStyle(4, 0x1d1f33, 1);
    g.strokePoints(pts.slice(0, n + 1), false);
    // 풀 줄무늬
    g.fillStyle(0x58b947, 1);
    for (let i = 0; i < n; i += 2) {
      const x = x0 + (span * i) / n + 6;
      g.fillTriangle(x, y + dir * -2, x + 8, y + dir * -2, x + 4, y + dir * -10);
    }
  }

  // 아래 칸: 경기장 아래 끝부터 화면 맨 아래(홈 막대 뒤)까지. 에너지 바 + 카드 4장 (폰이 길수록 여유 있게)
  createBottomPanel() {
    const { WIDTH } = CONFIG;
    const v = this.view;
    const top = CONFIG.LAYOUT.ARENA_BOTTOM;
    const B = v.safeBottom;
    const avail = B - top;                       // 292 이상
    const extra = Math.max(0, avail - 295);
    const D = 3000;

    // 진한 파랑 판 + 비스듬한 무늬 + 위 끝 금색 줄 (화면 아래 끝·양옆 끝까지)
    const g = this.add.graphics().setDepth(D);
    const L0 = v.left;
    const W0 = v.right - v.left;
    g.fillStyle(0x18204a, 1);
    g.fillRect(L0, top, W0, v.bottom - top);
    g.fillStyle(0x1f2a5c, 1);
    g.fillRect(L0, top, W0, Math.min(120, avail * 0.4));
    g.lineStyle(10, 0xffffff, 0.035);
    for (let x = L0 - (v.bottom - top); x < v.right; x += 46) g.lineBetween(x, v.bottom, x + (v.bottom - top), top);
    g.fillStyle(0x0b0e1a, 1);
    g.fillRect(L0, top, W0, 6);
    g.fillStyle(0xffd23f, 0.85);
    g.fillRect(L0, top + 6, W0, 3);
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
    this.energyMaxText = this.add.text(barX + barW + 46, barY, `최대\n${CONFIG.ENERGY_MAX}`, {
      fontFamily: CONFIG.FONT, fontSize: '20px', fontStyle: 'bold', color: '#d9b8ff', align: 'center', lineSpacing: -4,
    }).setOrigin(0.5).setDepth(D + 1);
    this.add.circle(58, barY, 38, 0x0b0e1a).setDepth(D + 3);
    this.add.circle(58, barY, 34, CONFIG.COLORS.energy).setStrokeStyle(5, 0xffffff).setDepth(D + 3);
    this.energyText = this.add.text(58, barY, '5', {
      fontFamily: CONFIG.FONT, fontSize: '42px', fontStyle: 'bold', color: '#ffffff', stroke: '#3a1052', strokeThickness: 6,
    }).setOrigin(0.5).setDepth(D + 4);

    // 손 4장 (오른쪽) + "다음" 카드 (왼쪽 작게): 얼굴 중심 그림 + 아래 가운데 비용 배지 (끌어서 낸다)
    const hint = extra >= 44;
    const cardsTop = barY + barH / 2 + 18;
    const cardsBottom = B - (hint ? 40 : 8);
    const nextW = 84;
    const left = 14 + nextW + 14;                   // 손 카드가 시작하는 x
    const cardW = Math.max(110, Math.min(140, Math.floor((WIDTH - left - 10 - 3 * 12) / 4), Math.floor((cardsBottom - cardsTop) / 1.26)));
    const cardH = Math.round(cardW * 1.26);
    const cardY = Math.round((cardsTop + cardsBottom) / 2);
    const gap = cardW + 12;
    this.hand = { y: cardY, w: cardW, h: cardH, x0: left + cardW / 2, gap };
    this.cardViews = [];
    for (let i = 0; i < CONFIG.HAND_SIZE; i++) this.cardViews.push(this.makeHandSlot(i, this.cycle.hand[i]));
    // 다음 카드
    const nx = 14 + nextW / 2;
    this.nextPos = { x: nx, y: cardY + 10 };
    this.add.text(nx, cardY - nextW * 0.63 - 14, '다음', {
      fontFamily: CONFIG.FONT, fontSize: '20px', fontStyle: 'bold', color: '#9fb4ff',
    }).setOrigin(0.5).setDepth(D + 1);
    this.nextView = null;
    this.refreshNext();

    if (hint) {
      this.add.text(WIDTH / 2, B - 20, '카드를 끌어서 내 진영(아래쪽)에 놓으세요', {
        fontFamily: CONFIG.FONT, fontSize: '20px', color: '#8a93b8',
      }).setOrigin(0.5).setDepth(D + 1);
    }
  }

  // 손의 i 번째 칸에 카드 놓기 (누르면 끌기 시작)
  makeHandSlot(i, key) {
    const h = this.hand;
    const x = h.x0 + i * h.gap;
    const card = this.handCard(x, h.y, key, h.w, h.h).setDepth(3010);
    card.key = key;
    card.homeY = h.y;
    card.homeX = x;
    card.frame.setInteractive({ useHandCursor: true });
    card.frame.on('pointerdown', (p) => this.startDrag(i, p));
    return card;
  }

  // "다음" 카드 (작게, 누를 수 없음)
  refreshNext() {
    if (this.nextView) this.nextView.destroy();
    this.nextView = null;
    const k = this.cycle.next;
    if (!k) return;
    this.nextView = this.handCard(this.nextPos.x, this.nextPos.y, k, 84, Math.round(84 * 1.26)).setDepth(3010).setAlpha(0.9);
  }

  // 손의 slot 카드를 냈다: 카드 순환을 돌리고 그 칸에 다음 카드가 날아 들어온다
  playSlot(slot) {
    if (!this.cycle.play(slot) && this.cycle.hand[slot] === undefined) return;
    this.refreshSlot(slot, true);
    this.refreshNext();
  }

  refreshSlot(slot, animate) {
    const old = this.cardViews[slot];
    if (old) { this.tweens.killTweensOf(old); old.destroy(); }
    const card = this.makeHandSlot(slot, this.cycle.hand[slot]);
    this.cardViews[slot] = card;
    if (animate) {
      card.setPosition(this.nextPos.x, this.nextPos.y).setScale(0.6).setAlpha(0.6);
      this.tweens.add({ targets: card, x: card.homeX, y: card.homeY, scale: 1, alpha: 1, duration: 220, ease: 'Cubic.easeOut' });
    }
  }

  // 손 전체를 카드 순환 상태대로 다시 그리기 (친구 대결에서 방장이 카드를 거절했을 때)
  rebuildHand() {
    this.cancelDrag();
    for (let i = 0; i < CONFIG.HAND_SIZE; i++) this.refreshSlot(i, false);
    this.refreshNext();
  }

  // 손에 든 카드 한 장: 얼굴·상반신을 크게 (ART.faceCrop), 이름은 작게, 에너지 비용은 아래 가운데 둥근 배지
  handCard(x, y, key, w, h) {
    const def = UNITS[key];
    const spell = !!def.spell; // 주문 카드는 보라색 틀 + "주문" 띠 (유닛 카드와 구별)
    const c = this.add.container(x, y);
    const k = w / 160;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(-w / 2 + 3, -h / 2 + 6, w, h, 18 * k);
    g.fillStyle(0x1d1f33, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 18 * k);
    g.fillStyle(spell ? 0x8a43d6 : 0x3a5fc0, 1);
    g.fillRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, 15 * k);
    // 그림 창 (위가 밝은 하늘색, 주문은 연보라)
    const pad = 9 * k;
    const winW = w - pad * 2;
    const winH = winW;
    const wx = -w / 2 + pad;
    const wy = -h / 2 + pad;
    g.fillStyle(spell ? 0xd7b8ff : 0x86c7f2, 1);
    g.fillRoundedRect(wx, wy, winW, winH, 11 * k);
    g.fillStyle(spell ? 0xb48af0 : 0x5f9fe0, 1);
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
    c.add([strip, name, rim, badge, cost]);
    if (spell) {
      // "주문" 띠 (그림 창 오른쪽 위)
      const tag = this.add.text(wx + winW + 2, wy - 2, '주문', {
        fontFamily: CONFIG.FONT, fontSize: Math.round(15 * k) + 'px', fontStyle: 'bold', color: '#ffffff',
        backgroundColor: '#6a2fb8', padding: { x: Math.round(6 * k), y: Math.round(2 * k) },
      }).setOrigin(1, 0);
      c.add(tag);
    }
    // 카드 레벨 배지 (혼자 하기, 레벨 2 이상이면 색으로)
    if (this.levels) {
      const lv = this.levelOf('player', key);
      const col = CONFIG.LEVEL_COLORS[lv - 1];
      const lb = this.add.graphics();
      lb.fillStyle(col, 1);
      lb.fillRoundedRect(wx - 2, wy - 2, 44 * k, 24 * k, 10 * k);
      lb.lineStyle(2, 0x1d1f33, 1);
      lb.strokeRoundedRect(wx - 2, wy - 2, 44 * k, 24 * k, 10 * k);
      const lt = this.add.text(wx - 2 + 22 * k, wy - 2 + 12 * k, `Lv${lv}`, {
        fontFamily: CONFIG.FONT, fontSize: Math.round(15 * k) + 'px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 3,
      }).setOrigin(0.5);
      c.add([lb, lt]);
    }
    c.add(frame);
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
    this.scoreText.setText(`깬 탑  ${this.brokeBy('player')} : ${this.brokeBy('enemy')}`);
    // 시간 상자 모양: 보통 → 에너지 2배(남은 30초) → 연장전. 바뀌는 순간 안내 (친구 폰도 같은 값으로)
    const st = this.phase !== 'playing' && this.phase !== 'ending' ? 'normal'
      : this.overtime ? 'overtime' : this.timeLeft <= CONFIG.DOUBLE_ENERGY_AT ? 'double' : 'normal';
    if (st !== this.hudState) {
      const prev = this.hudState;
      this.hudState = st;
      const look = { normal: [0xffd23f, '남은 시간', '#ffd23f'], double: [0xc04cf5, '에너지 2배!', '#e9b0ff'], overtime: [0xff5a5a, '연장전', '#ff9b9b'] }[st];
      this.drawTimerBox(look[0]);
      this.timerLabel.setText(look[1]).setColor(look[2]);
      this.energyMaxText.setText(st === 'normal' ? `최대\n${CONFIG.ENERGY_MAX}` : `×2\n최대 ${CONFIG.ENERGY_MAX}`);
      if (prev && this.phase === 'playing') {
        if (st === 'double') { this.toast('에너지 2배!', '#e9b0ff', 56); SOUND.play(this, 'double_energy'); }
        if (st === 'overtime') { this.toast('연장전! 먼저 탑을 깨면 승리', '#ffd23f', 44); SOUND.play(this, 'overtime'); }
      }
    }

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
    if (def.spell) return this.startSpellDrag(slot, card, def, wp, pointer);

    const ghost = this.add.container(wp.x, wp.y).setDepth(3500);
    const r = unitArtR(def);
    if (def.projectile) {
      ghost.add(this.add.circle(0, 0, def.range + unitRadius(def), 0xffffff, 0.08).setStrokeStyle(3, 0xffffff, 0.5));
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

  // 주문 카드 끌기: 놓을 자리에 범위 원을 미리 보여 준다 (전장 어디든)
  startSpellDrag(slot, card, def, wp, pointer) {
    const R = def.spell.radius;
    const ghost = this.add.container(wp.x, wp.y).setDepth(3500);
    const ok = this.add.circle(0, 0, R, 0xffffff, 0.16).setStrokeStyle(4, 0xffffff, 0.85);
    const bad = this.add.circle(0, 0, R, 0xff5a5a, 0.16).setStrokeStyle(4, 0xff7070, 0.9).setVisible(false);
    const icon = this.add.image(0, 0, def.art);
    icon.setScale(Math.min(72 / icon.width, 72 / icon.height)).setAlpha(0.9);
    ghost.add([ok, bad, icon]);
    this.drag = { slot, key: card.key, ghost, imgs: [], spellLook: { ok, bad, icon }, pointerId: pointer.id, valid: false, x: wp.x, y: wp.y };
    SOUND.play(this, 'card_drag');
    card.y = card.homeY - 16;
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
    if (d.spellLook) {
      d.valid = this.inField(d.x, d.y) && enoughEnergy;
      d.spellLook.ok.setVisible(d.valid);
      d.spellLook.bad.setVisible(!d.valid);
      return;
    }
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
    if (def.spell ? !this.inField(d.x, d.y) : !this.inZone('player', d.x, d.y)) {
      this.toast(def.spell ? '전장 안에 놓아 주세요' : '내 진영(아래쪽)에만 놓을 수 있어요', '#ffb0b0', 30);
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
    this.deploy(d.key, d.x, d.y, d.slot);
  }

  // 내 카드 내기. 혼자 하기는 바로 소환, 친구 대결은 js/duel.js 가 처리 (방장: 양쪽 같은 지연 뒤 소환 / 상대 폰: 방장에게 요청)
  deploy(key, x, y, slot = this.cycle.slotOf(key)) {
    if (this.duel) return this.duel.localDeploy(key, x, y, slot);
    if (this.playCard(key, 'player', x, y)) {
      this.energy -= UNITS[key].cost;
      if (slot >= 0) this.playSlot(slot);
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

  // 주문을 놓을 수 있는 곳: 전장 안 어디든 (RR-14)
  inField(x, y) {
    const L = CONFIG.LAYOUT;
    return x >= 0 && x <= CONFIG.WIDTH && y >= L.ARENA_TOP && y <= L.ARENA_BOTTOM;
  }

  // 카드 한 장 내기: 유닛은 소환, 주문은 그 자리에 효과 (플레이어·컴퓨터·친구 대결 방장이 모두 이것을 쓴다)
  playCard(key, team, x, y) {
    return isSpell(key) ? this.castSpell(key, team, x, y) : this.spawnUnit(key, team, x, y);
  }

  // ---------------- 주문 (RR-14) ----------------
  // 판정은 여기(updateSpells)에서 dt 로 진행한다 → 고정 씨앗 자동 대전에서도 같은 결과. 연출은 spellFx (판정과 상관없음)
  castSpell(key, team, x, y) {
    const def = UNITS[key];
    if (!def || !def.spell || this.phase !== 'playing' || !this.inField(x, y)) return null;
    const sp = { key, def, team, x, y, t: 0, hit: 0, done: false, lv: this.levelOf(team, key) };
    this.spells.push(sp);
    this.stats[team].spawned += 1; // 카드 한 장 = 1번
    this.netEvent('sp', key, team, x, y);
    this.spellFx(key, team, x, y);
    return sp;
  }

  updateSpells(dt) {
    if (!this.spells.length) return;
    for (const sp of this.spells) {
      const S = sp.def.spell;
      const t0 = sp.t;
      sp.t += dt;
      if (S.kind === 'arrows') {
        // time 초 동안 hits 번에 나눠서 (0.2 · 0.4 · 0.6초)
        while (sp.hit < S.hits && sp.t >= (S.time * (sp.hit + 1)) / S.hits) {
          sp.hit += 1;
          this.spellHit(sp, spellDamage(sp.def, sp.lv) / S.hits, 0);
        }
        if (sp.hit >= S.hits) sp.done = true;
      } else if (S.kind === 'meteor') {
        if (sp.t >= S.delay) {
          this.spellHit(sp, spellDamage(sp.def, sp.lv), S.push);
          sp.done = true;
        }
      } else if (S.kind === 'whirl') {
        const left = S.pull - t0; // 이번 걸음을 시작할 때 남은 끌기 시간
        if (left > 0) this.spellPull(sp, Math.min(dt, left), Math.max(0, S.pull - sp.t) + S.stun);
        if (sp.t >= S.pull) {
          if (S.damage > 0) this.spellHit(sp, spellDamage(sp.def, sp.lv), 0); // 다 모았을 때 아주 약한 피해 한 번
          sp.done = true;
        }
      } else sp.done = true;
    }
    this.spells = this.spells.filter((sp) => !sp.done);
  }

  // 범위 안의 적에게 피해 (+ 밀쳐 내기). 탑은 towerPct 만큼만
  spellHit(sp, dmg, push) {
    const S = sp.def.spell;
    const foe = sp.team === 'player' ? 'enemy' : 'player';
    const amount = Math.round(dmg);
    for (const u of this.units.slice()) {
      if (!u.alive || u.team !== foe) continue;
      if (u.flying && !S.air) continue;
      const d = Phaser.Math.Distance.Between(sp.x, sp.y, u.x, u.y);
      if (d - u.radius > S.radius) continue;
      if (amount > 0) u.takeDamage(amount);
      if (push && u.alive && !u.flying) {
        const k = push * Math.min(1, 26 / u.radius); // 큰 유닛은 덜 밀린다
        const nx = d > 0.01 ? (u.x - sp.x) / d : 0;
        const ny = d > 0.01 ? (u.y - sp.y) / d : (foe === 'enemy' ? -1 : 1);
        u.x += nx * k;
        u.y += ny * k;
      }
    }
    if (S.towerPct > 0 && amount > 0) {
      for (const t of this.towers[foe]) {
        if (!t.alive) continue;
        const d = Phaser.Math.Distance.Between(sp.x, sp.y, t.x, t.y);
        if (d - t.radius <= S.radius) t.takeDamage(Math.round(amount * S.towerPct));
      }
    }
  }

  // 회오리: 범위 안 땅의 적을 가운데로 끌고, 멈춤 시간을 건다 (큰 유닛은 덜 끌린다)
  spellPull(sp, dt, stunFor) {
    const S = sp.def.spell;
    const foe = sp.team === 'player' ? 'enemy' : 'player';
    for (const u of this.units) {
      if (!u.alive || u.team !== foe || u.flying) continue;
      const dx = sp.x - u.x;
      const dy = sp.y - u.y;
      const d = Math.hypot(dx, dy);
      if (d - u.radius > S.radius) continue;
      u.stunT = Math.max(u.stunT, stunFor);
      u.walkRun = 0;
      u.charging = false;
      if (d < 1) continue;
      const step = Math.min(d, S.pullSpeed * Phaser.Math.Clamp(24 / u.radius, 0.4, 1) * dt);
      u.x += (dx / d) * step;
      u.y += (dy / d) * step;
    }
  }

  // 주문 연출 (판정과 상관없음, 무작위 없음). 친구 대결의 상대 폰도 이것으로 같은 모양을 그린다
  spellFx(key, team, x, y) {
    const def = UNITS[key];
    const S = def.spell;
    const col = CONFIG.COLORS[team];
    const total = S.kind === 'arrows' ? S.time + 0.4 : S.kind === 'meteor' ? S.delay + 0.3 : S.pull + S.stun;
    // 바닥에 범위 원 (팀 색)
    const area = this.add.graphics().setDepth(-3);
    area.fillStyle(col, 0.13);
    area.fillCircle(x, y, S.radius);
    area.lineStyle(4, col, 0.7);
    area.strokeCircle(x, y, S.radius);
    area.setAlpha(0);
    this.tweens.add({ targets: area, alpha: 1, duration: 120 });
    this.tweens.add({ targets: area, alpha: 0, delay: total * 1000, duration: 300, onComplete: () => area.destroy() });
    if (S.kind === 'arrows') this.arrowsFx(def, x, y);
    else if (S.kind === 'meteor') this.meteorFx(def, x, y);
    else if (S.kind === 'whirl') this.whirlFx(def, x, y);
  }

  // 화살비: 화살 15개가 원 안 정해진 자리(해바라기 씨 배열)에 0.6초에 걸쳐 쏟아진다
  arrowsFx(def, x, y) {
    const S = def.spell;
    const n = 15;
    SOUND.play(this, 'arrow_shoot');
    for (let i = 0; i < n; i++) {
      const r = S.radius * 0.9 * Math.sqrt((i + 0.5) / n);
      const a = i * 2.39996;
      const ax = x + Math.cos(a) * r;
      const ay = y + Math.sin(a) * r;
      const arrow = this.add.image(ax, ay - 170, def.fx).setDepth(1600).setAlpha(0);
      arrow.setScale(52 / arrow.height);
      const delay = (i / n) * S.time * 900;
      this.tweens.add({ targets: arrow, y: ay, alpha: 1, delay, duration: 150, ease: 'Quad.easeIn', onComplete: () => {
        arrow.setDepth(ay);
        this.tweens.add({ targets: arrow, alpha: 0, delay: 260, duration: 240, onComplete: () => arrow.destroy() });
      } });
    }
    for (let k = 1; k <= S.hits; k++) this.time.delayedCall((S.time * k / S.hits) * 1000, () => SOUND.play(this, 'arrow_hit'));
  }

  // 불덩이: 그림 그대로의 각도로 왼쪽 위에서 오른쪽 아래로 비스듬히 떨어져 땅에 닿으면 폭발
  meteorFx(def, x, y) {
    const S = def.spell;
    const ms = S.delay * 1000;
    SOUND.play(this, 'fire_cast');
    const shadow = this.add.ellipse(x, y, S.radius * 1.6, S.radius * 0.7, 0x000000, 0.0).setDepth(-2);
    this.tweens.add({ targets: shadow, fillAlpha: 0.35, scale: { from: 0.4, to: 1 }, duration: ms, ease: 'Quad.easeIn' });
    const m = this.add.image(x - 230, y - 330, def.fx).setOrigin(0.62, 0.72).setDepth(2600);
    m.setScale(150 / m.height * 0.8);
    this.tweens.add({ targets: m, x, y, scale: 150 / m.height, duration: ms, ease: 'Quad.easeIn', onComplete: () => {
      m.destroy();
      shadow.destroy();
      SOUND.play(this, 'fire_boom');
      this.impact(0.007, 140);
      this.ring(x, y, 0xffffff, 30, S.radius * 2.6, 300, 2500);
      this.ring(x, y, 0xff7b29, 20, S.radius * 3.2, 520, 2500);
      // 불티: 정해진 8방향
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        const p = this.add.image(x, y, 'fx_spark').setDepth(2500).setTint(i % 2 ? 0xffd23f : 0xff4a2e).setScale(1.3);
        this.tweens.add({ targets: p, x: x + Math.cos(a) * S.radius * 1.3, y: y + Math.sin(a) * S.radius * 1.0, alpha: 0, scale: 0.2, duration: 420, ease: 'Cubic.easeOut', onComplete: () => p.destroy() });
      }
      // 그을린 자국
      const scorch = this.add.ellipse(x, y, S.radius * 1.5, S.radius * 0.9, 0x2a1a10, 0.4).setDepth(-2);
      this.tweens.add({ targets: scorch, alpha: 0, delay: 600, duration: 900, onComplete: () => scorch.destroy() });
    } });
  }

  // 회오리: 위에서 본 소용돌이가 돌면서 커졌다가(끌기), 멈춤 동안 옅어지며 작아진다
  whirlFx(def, x, y) {
    const S = def.spell;
    SOUND.play(this, 'double_energy', 0.5);
    const w = this.add.image(x, y, def.fx).setDepth(-4).setAlpha(0.9);
    const full = (S.radius * 2.1) / w.width;
    w.setScale(full * 0.2);
    this.tweens.add({ targets: w, scale: full, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({ targets: w, angle: -900, duration: (S.pull + S.stun) * 1000, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: w, scale: full * 0.55, alpha: 0, delay: S.pull * 1000, duration: S.stun * 1000, ease: 'Quad.easeIn', onComplete: () => w.destroy() });
  }

  // ---------------- 유닛 · 발사체 ----------------
  // 카드 한 장에 여러 마리가 나오는 유닛(count)의 자리: 놓은 곳을 가운데로 한 삼각형
  static spawnOffsets(def) {
    const n = def.count || 1;
    if (n === 1) return [{ x: 0, y: 0 }];
    const d = unitRadius(def) * 1.7;
    return Array.from({ length: n }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
      return { x: Math.cos(a) * d, y: Math.sin(a) * d };
    });
  }

  // 카드 레벨 (레벨이 없는 판은 1)
  levelOf(team, key) {
    if (!this.levels) return 1;
    return team === 'player' ? (this.levels.player[key] || 1) : (this.levels.enemy || 1);
  }

  spawnUnit(key, team, x, y) {
    const def = UNITS[key];
    if (!def || this.phase !== 'playing' || !this.inZone(team, x, y)) return null;
    let first = null;
    const lv = this.levelOf(team, key);
    for (const o of BattleScene.spawnOffsets(def)) {
      const u = new Unit(this, key, team, x + o.x, y + o.y, 1, lv);
      this.units.push(u);
      first = first || u;
    }
    this.stats[team].spawned += 1; // 카드 한 장 = 1번 소환
    this.landFx(x, y, unitRadius(def) * ((def.count || 1) > 1 ? 2.2 : 1));
    const deploySound = { scout: 'deploy_scout', griffon: 'deploy_griffon', giant: 'deploy_giant' }[key] || 'deploy';
    SOUND.play(this, deploySound, team === 'enemy' ? 0.6 : 1);
    return first;
  }

  // splash > 0 이면 맞은 자리 둘레의 적 모두에게 피해 (화염 마법사)
  // cosmetic = 모양만 (친구 대결 상대 폰: 피해는 방장 폰이 계산해서 알려 준다)
  fireProjectile(source, target, key, damage, speed, sx, sy, splash = 0, cosmetic = false) {
    const img = ART.place(this.add.image(sx, sy, key), key, 1, sy).setDepth(1500);
    const slow = source.def && source.def.slow ? source.def.slow : null; // 서리 마법사: 맞으면 느려짐
    const pr = { img, key, target, damage, speed, splash, slow, team: source.team, cosmetic };
    // 탑 (RR-13, 연출만): 판정의 포탄(img)은 그대로 shootY 에서 날아가되 숨기고,
    //   병사 쇠뇌 끝에서 나간 화살 그림(show)이 0.18초 동안 포탄 자리로 합쳐지며 따라간다.
    if (source.isTower && source.muzzle) {
      source.onShoot(target);
      const m = source.muzzle();
      img.setVisible(false);
      pr.show = ART.place(this.add.image(m.x, m.y, 'proj_arrow'), 'proj_arrow', 1.15, m.y).setDepth(1500);
      pr.off = { x: m.x - sx, y: m.y - sy };
      pr.age = 0;
      pr.show.rotation = Math.atan2(target.y - m.y, target.x - m.x);
    }
    this.projectiles.push(pr);
    if (!cosmetic) this.netEvent('a', source, target);
    const sfx = pr.show ? 'arrow_shoot' : { proj_arrow: 'arrow_shoot', proj_fireball: 'fire_cast', proj_ball: 'cannon_fire', proj_heal: 'arrow_shoot', proj_frost: 'arrow_shoot' }[key];
    SOUND.play(this, sfx);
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
          if (!pr.splash) SOUND.play(this, pr.key === 'proj_ball' && !pr.show ? 'cannon_hit' : 'arrow_hit');
        } else if (pr.splash) this.splashDamage(pr, pr.last.gx, pr.last.gy);
        else {
          pr.target.takeDamage(pr.damage);
          if (pr.slow && pr.target.applySlow) pr.target.applySlow(pr.slow.pct, pr.slow.sec);
          SOUND.play(this, pr.key === 'proj_ball' && !pr.show ? 'cannon_hit' : 'arrow_hit');
        }
        pr.done = true;
        continue;
      }
      pr.img.x += (dx / dist) * step;
      pr.img.y += (dy / dist) * step;
      pr.img.rotation = Math.atan2(dy, dx);
      if (pr.show) {
        // 보이는 화살: 쇠뇌 끝 → 0.18초 동안 진짜 포탄 자리로 합쳐진다 (판정과 상관없음)
        pr.age += dt;
        const f = Math.max(0, 1 - pr.age / 0.18);
        const nx = pr.img.x + pr.off.x * f * f;
        const ny = pr.img.y + pr.off.y * f * f;
        pr.show.rotation = Math.atan2(ty - ny, tx - nx);
        pr.show.x = nx;
        pr.show.y = ny;
      }
    }
    this.projectiles = this.projectiles.filter((pr) => {
      if (pr.done) { pr.img.destroy(); if (pr.show) pr.show.destroy(); }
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

  splashFx(gx, gy, splash, ground = false) {
    if (ground) {
      // 바위 거북의 내려찍기: 흙먼지 고리 (무작위 없이)
      SOUND.play(this, 'deploy_giant', 0.8);
      this.ring(gx, gy, 0xc9b48a, 20, splash * 2.4, 360, 1600);
      this.stepDust(gx, gy, splash);
      return;
    }
    SOUND.play(this, 'fire_boom');
    this.impact(0.003, 90);
    this.ring(gx, gy, 0xff7b29, 20, splash * 2.4, 380, 1600);
    this.sparks(gx, gy, 10, [0xffd23f, 0xff7b29, 0xff4a2e], splash, 360, 1600);
  }

  // 바위 거북의 근접 범위 공격: 표적과 그 둘레 splash 안의 땅의 적 유닛 모두 (표적이 탑이면 탑 + 둘레 유닛)
  meleeSplash(src, target, dmg) {
    const foe = src.team === 'player' ? 'enemy' : 'player';
    target.takeDamage(dmg, src);
    const tx = target.x;
    const ty = target.y;
    for (const u of this.units) {
      if (!u.alive || u === target || u.team !== foe || u.flying) continue;
      if (Phaser.Math.Distance.Between(tx, ty, u.x, u.y) - u.radius <= src.def.splash) u.takeDamage(dmg, src);
    }
    this.netEvent('x', tx, ty, src.def.splash);
    this.splashFx(tx, ty, src.def.splash, true);
  }

  // 치유사: 둘레 아군(자기 제외)을 회복. 회복한 유닛이 있으면 초록 고리
  healAround(src) {
    const h = src.def.heal;
    const amt = Math.round(h.amount * (1 + CONFIG.LEVEL_STEP * ((src.level || 1) - 1)));
    let any = false;
    for (const u of this.units) {
      if (!u.alive || u === src || u.team !== src.team || u.hp >= u.maxHp) continue;
      if (Phaser.Math.Distance.Between(src.x, src.y, u.x, u.y) - u.radius > h.radius) continue;
      const add = Math.min(amt, u.maxHp - u.hp);
      u.hp += add;
      u.refreshBar();
      this.netEvent('hl', u, add);
      this.healFx(u, add);
      any = true;
    }
    if (any) this.netEvent('hs', src), this.healPulseFx(src);
  }

  healFx(u, amount) {
    if (!u || !u.alive) return;
    const t = this.add.text(u.x, u.y - u.radius - u.lift - 6, '+' + Math.round(amount), {
      fontFamily: CONFIG.FONT, fontSize: '24px', fontStyle: 'bold', color: '#9cf27a', stroke: '#1d1f33', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(2600);
    this.tweens.add({ targets: t, y: t.y - 36, alpha: 0, duration: 650, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  healPulseFx(src) {
    if (!src || !src.alive) return;
    this.ring(src.x, src.y, 0x9cf27a, 20, src.def.heal.radius * 2, 420, 900);
  }

  // 바위 거북이 쓰러지면: 그 자리에 딸림 유닛 (계산하는 폰만, 카드 수에는 안 셈)
  spawnTokens(src) {
    const ds = src.def.deathSpawn;
    const def = UNITS[ds.key];
    if (!def || this.phase === 'intro') return;
    const lv = this.levelOf(src.team, src.key);
    for (let i = 0; i < ds.count; i++) {
      const a = (i / ds.count) * Math.PI * 2 + Math.PI / 2;
      const d = unitRadius(def) * 1.6;
      const u = new Unit(this, ds.key, src.team, src.x + Math.cos(a) * d, src.y + Math.sin(a) * d * 0.6, 1, lv);
      this.units.push(u);
    }
  }

  // 친구 대결 방장 폰: 상대 폰에 보여 줄 일(공격, 피해, 쓰러짐, 합체, 범위 폭발)을 모은다. 혼자 하기에서는 아무것도 안 함
  netEvent(type, a, b, c, d) {
    if (this.duel && this.duel.event) this.duel.event(type, a, b, c, d);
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

    // 탑 안으로 파고들지 않게, 강(다리 밖)에 들어가지 않게, 전장 밖으로 나가지 않게
    const L = CONFIG.LAYOUT;
    const R = L.RIVER_Y;
    for (const u of us) {
      if (!u.alive) continue;
      if (!u.flying && Math.abs(u.y - R) < L.RIVER_HALF + u.radius * 0.5 && !L.BRIDGES.some((bx) => Math.abs(u.x - bx) <= L.BRIDGE_HALF)) {
        u.y = R + (u.y < R ? -1 : 1) * (L.RIVER_HALF + u.radius * 0.5);
      }
      for (const t of this.towerList) {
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
  // 탑이 깨졌을 때: 본진이면 바로 끝. 날개면 같은 편 본진이 깨어나고, 연장전이면 바로 끝.
  onTowerDestroyed(tower) {
    tower.crumble();
    this.explode(tower.x, tower.y + tower.look.boomY);
    SOUND.play(this, 'tower_down');
    HAPTIC.buzz('tower');
    if (this.phase !== 'playing') return;
    const by = tower.team === 'enemy' ? 'player' : 'enemy';
    const res = by === 'player' ? 'win' : 'lose';
    if (tower.kind === 'main') { this.endMatch(res, 'tower'); return; }
    this.aiReact(by === 'enemy' ? 'brokeMine' : 'lostTower');
    this.towers[tower.team][0].wake();
    if (this.overtime) { this.endMatch(res, 'overtime'); return; }
    this.toast(by === 'player' ? '상대 탑을 깼어요!' : '내 탑이 깨졌어요!', by === 'player' ? '#ffd23f' : '#ffb0b0', 40);
  }

  // 시간이 끝났는데 깬 탑 수가 같으면: 연장전 (먼저 탑 하나를 깨는 쪽이 승리)
  startOvertime() {
    this.overtime = true;
    this.timeLeft = CONFIG.OVERTIME_SECONDS;
    this.lastTick = null;
  }

  endMatch(result, reason) {
    this.phase = 'ending';
    if (this.emotePicker) { this.emotePicker.destroy(); this.emotePicker = null; }
    if (result === 'win' || result === 'lose') this.aiReact(result === 'win' ? 'lose' : 'win'); // 컴퓨터 쪽에서 본 결과
    SOUND.stopMusic(this);
    this.cancelDrag(); // 끌던 카드는 놓지 않고 취소 (손을 떼도 아무 일 없음)
    const data = {
      result,
      reason,
      broke: { player: this.brokeBy('player'), enemy: this.brokeBy('enemy') },
      towerHp: { player: this.towers.player.map((t) => Math.ceil(t.hp)), enemy: this.towers.enemy.map((t) => Math.ceil(t.hp)) },
      playerHp: this.towers.player.reduce((a, t) => a + Math.ceil(t.hp), 0),
      enemyHp: this.towers.enemy.reduce((a, t) => a + Math.ceil(t.hp), 0),
      overtime: this.overtime,
      stats: this.stats,
      deck: this.deck,
      enemyDeck: this.enemyDeck,
      levelKey: this.levelKey,
      practice: this.practice,
      ranked: this.ranked,
    };
    // 혼자 하기 "전투": 트로피·골드·카드 열림을 저장하고, 결과 화면이 연출에 쓸 값을 받는다
    if (this.ranked && result !== 'void') data.reward = PROGRESS.addMatch(result);
    // 길잡이 판: 끝낸 것으로 저장 (처음 끝낼 때만 골드 조금)
    if (this.guide) {
      this.guide.finish();
      data.tutorial = true;
      data.tutReward = PROGRESS.finishTutorial(true);
    }
    this.lastResult = data;
    if (this.duel) {
      data.duel = true;
      // 친구별 전적 (각자 자기 폰에 자기 기준으로 적는다. 무효는 안 적음)
      if (result !== 'void') PROFILE.addResult(NET.oppId, NET.oppName, result);
    }
    if (this.duel && this.duel.onEnd) this.duel.onEnd(data); // 방장: 상대 폰에 결과 알리기
    if (reason === 'time' || (reason === 'overtime' && result === 'draw')) this.toast('시간 종료!', '#ffffff', 56);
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
      if (!(this.guide && this.guide.holdTime)) this.timeLeft -= dt; // 길잡이 ①~④ 동안은 시간이 멈춘다
      if (this.guide) this.guide.update();
      // 남은 10초: 1초마다 째깍
      const sec = Math.ceil(this.timeLeft);
      if (sec <= 10 && sec > 0 && sec !== this.lastTick) {
        this.lastTick = sec;
        SOUND.play(this, 'tick');
      }
      this.energy = Math.min(CONFIG.ENERGY_MAX, this.energy + CONFIG.ENERGY_PER_SECOND * this.energyRate() * dt);
      this.ai.update(dt);
      this.refreshDrag();
    }

    if (this.phase !== 'intro') {
      for (const u of this.units) u.update(dt);
      this.updateSpells(dt);
      this.resolveContacts();
      for (const t of this.towerList) t.update(dt);
      this.updateProjectiles(dt);
      this.units = this.units.filter((u) => u.alive);
    }

    if (this.phase === 'playing' && this.timeLeft <= 0) {
      this.timeLeft = 0;
      const p = this.brokeBy('player');
      const e = this.brokeBy('enemy');
      if (p !== e) this.endMatch(p > e ? 'win' : 'lose', this.overtime ? 'overtime' : 'time');
      else if (!this.overtime) this.startOvertime();
      else this.endMatch('draw', 'overtime');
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
