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
    const dim = add(this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x0b0e1a, 0.62).setOrigin(0).setDepth(4600));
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
  createTopBar() {
    const { WIDTH } = CONFIG;
    this.add.rectangle(0, 0, WIDTH, CONFIG.LAYOUT.TOP_BAR, 0x1d2140).setOrigin(0).setDepth(3000);
    this.add.text(20, 35, this.mode === 'solo' ? '● 컴퓨터' : '● ' + DUEL.oppLabel(), {
      fontFamily: CONFIG.FONT, fontSize: '24px', fontStyle: 'bold', color: '#ff8a8a',
    }).setOrigin(0, 0.5).setDepth(3001);
    // 컴퓨터 덱 4장 (작은 그림) — 상대가 무엇을 낼 수 있는지 보면서 작전을 세운다
    this.enemyDeck.forEach((key, i) => {
      const x = 150 + i * 38;
      this.add.circle(x, 35, 17, 0x2a2f55).setStrokeStyle(2, 0x4a5285).setDepth(3001);
      const img = this.add.image(x, 35, UNITS[key].art).setDepth(3002);
      img.setScale(Math.min(30 / img.width, 30 / img.height));
    });
    // 오른쪽 끝: 혼자 하기는 난이도, 친구 대결은 연결 상태(응답 시간, 직접/중계)
    const soloLabel = (this.practice ? '연습 · ' : '') + CONFIG.AI.LEVELS[this.levelKey].label;
    this.topRightText = this.add.text(WIDTH - 20, 35, this.mode === 'solo' ? soloLabel : '', {
      fontFamily: CONFIG.FONT, fontSize: '22px', color: '#8a93b8', align: 'right',
    }).setOrigin(1, 0.5).setDepth(3001);
    SOUND.addMuteButton(this, WIDTH - (this.mode === 'solo' && this.practice ? 150 : 110), 35, 3002).setFontSize(30); // 연습은 글자가 길어 조금 왼쪽
    this.timerText = this.add.text(WIDTH / 2, 35, '2:00', {
      fontFamily: CONFIG.FONT, fontSize: '44px', fontStyle: 'bold', color: '#ffffff', stroke: '#0b0e1a', strokeThickness: 6,
    }).setOrigin(0.5).setDepth(3001);
  }

  createBottomPanel() {
    const { WIDTH, HEIGHT } = CONFIG;
    const top = CONFIG.LAYOUT.ARENA_BOTTOM;
    this.add.rectangle(0, top, WIDTH, HEIGHT - top, 0x232846).setOrigin(0).setDepth(3000);
    this.add.rectangle(0, top, WIDTH, 6, 0x1d1f33).setOrigin(0).setDepth(3001);

    // 에너지 바
    const barX = 110;
    const barY = 1022;
    const barW = 580;
    const barH = 34;
    this.energyBar = { x: barX, w: barW };
    const eg = this.add.graphics().setDepth(3001);
    eg.fillStyle(0x12152a, 1);
    eg.fillRoundedRect(barX - 4, barY - barH / 2 - 4, barW + 8, barH + 8, 12);
    this.energyFill = this.add.rectangle(barX, barY, barW, barH, CONFIG.COLORS.energy).setOrigin(0, 0.5).setDepth(3002);
    const dg = this.add.graphics().setDepth(3003);
    dg.lineStyle(3, 0x12152a, 1);
    for (let i = 1; i < CONFIG.ENERGY_MAX; i++) {
      const x = barX + (barW / CONFIG.ENERGY_MAX) * i;
      dg.lineBetween(x, barY - barH / 2, x, barY + barH / 2);
    }
    this.add.circle(58, barY, 32, CONFIG.COLORS.energy).setStrokeStyle(5, 0xffffff).setDepth(3003);
    this.energyText = this.add.text(58, barY, '5', {
      fontFamily: CONFIG.FONT, fontSize: '36px', fontStyle: 'bold', color: '#ffffff', stroke: '#3a1052', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(3004);

    // 카드 칸 4개 (예전의 잠긴 2칸은 없앴다 → 카드를 크게: 손가락으로 끌기 쉽고, 4단계 레벨 배지 자리도 생김)
    const cardW = 142;
    const cardY = 1150;
    const gap = 172;
    this.cardViews = [];
    for (let i = 0; i < CONFIG.HAND_SIZE; i++) {
      const x = WIDTH / 2 + (i - (CONFIG.HAND_SIZE - 1) / 2) * gap;
      const key = this.deck[i];
      const card = createCardView(this, x, cardY, key, cardW).setDepth(3010);
      card.key = key;
      card.homeY = cardY;
      card.homeX = x;
      card.frame.setInteractive({ useHandCursor: true });
      card.frame.on('pointerdown', (p) => this.startDrag(i, p));
      this.cardViews.push(card);
    }

    this.add.text(WIDTH / 2, 1263, '카드를 끌어서 내 진영(아래쪽)에 놓으세요', {
      fontFamily: CONFIG.FONT, fontSize: '20px', color: '#8a93b8',
    }).setOrigin(0.5).setDepth(3001);
  }

  updateHud() {
    const t = Math.max(0, Math.ceil(this.timeLeft));
    this.timerText.setText(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    this.timerText.setColor(t <= 10 ? '#ff5a5a' : '#ffffff');

    this.energyFill.setScale(this.energy / CONFIG.ENERGY_MAX, 1);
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

  startDrag(slot, pointer) {
    if (this.phase !== 'playing' || this.drag) return;
    const card = this.cardViews[slot];
    const def = UNITS[card.key];

    const ghost = this.add.container(pointer.worldX, pointer.worldY).setDepth(3500);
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

    this.drag = { slot, key: card.key, ghost, imgs, pointerId: pointer.id, valid: false, x: pointer.worldX, y: pointer.worldY };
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
    d.x = p.worldX;
    d.y = p.worldY + offset;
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
