// 로비 (씬 이름은 예전처럼 'Title': 다른 화면들이 이 이름으로 돌아온다).
//   위 띠      이름 · 🏆 트로피 · 🪙 골드 · ⚙ 설정
//   아래 탭    [카드] [전투(홈)] [트로피 길] — 씬을 나누지 않고 이 씬 안의 페이지 3개를 옆으로 민다
//   홈         아레나 판(아레나 이름, 다음 열림까지 진행 바) · 전투 · 친구와 대결 · 연습 · 알림 줄 · 나가기
//   카드       카드 12장 (연 카드는 레벨 테두리, 안 연 카드는 자물쇠와 "🏆 N에서 열림"). 누르면 자세히
//   트로피 길  칸 목록과 받을 것 (받기는 3단계)
//   설정 창    소리 · 진동 · 사용법 · 홈 화면에 설치 · 진행 백업 코드 · 나가기
// 안드로이드 뒤로 가기: 창이 열려 있으면 닫기 → 카드·트로피 길이면 홈 → 홈이면 "한 번 더 누르면 종료됩니다"
class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  init(data) {
    this.startTab = (data && data.tab) || 'home';
    this.startToast = (data && data.toast) || null;
  }

  create() {
    const { WIDTH, HEIGHT } = CONFIG;
    fadeInScene(this);
    this.P = PROGRESS.get();
    this.popups = []; // 열린 창 (뒤로 가기로 위에서부터 닫는다)
    this.backBox = null;

    // 배경: 경기장 그림을 깔고 어둡게
    const bg = this.add.image(WIDTH / 2, HEIGHT / 2, 'arena_bg');
    bg.setScale(Math.max(WIDTH / bg.width, HEIGHT / bg.height));
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x0b0e1a, 0.7).setOrigin(0);

    this.TABS = ['cards', 'home', 'road'];
    this.pages = {};
    this.TABS.forEach((t) => { this.pages[t] = this.add.container(0, 0); });
    this.buildHome(this.pages.home);
    this.buildCards(this.pages.cards);
    this.buildRoad(this.pages.road);
    this.buildTopBar();
    this.buildTabBar();
    this.tab = null;
    this.setTab(this.startTab, true);

    this.events.once('shutdown', () => BACKNAV.resume());
    this.onInstallable = () => { if (this.settingsBox && this.settingsBox.open) { this.settingsBox.close(); this.openSettings(); } };
    window.addEventListener('rr-installable', this.onInstallable);
    this.events.once('shutdown', () => window.removeEventListener('rr-installable', this.onInstallable));

    SOUND.ensureMusic(this);
    SOUND.music(this, 'music_menu');
    PROGRESS.persist();

    // 이번에 불러오며 생긴 일 알림 (한 번만)
    const notes = PROGRESS.takeNotes();
    if (this.startToast) this.time.delayedCall(300, () => this.toastBig(this.startToast));
    else if (notes.includes('veteran')) this.time.delayedCall(700, () => this.toastBig(`그동안 함께해 줘서 고마워요!\n🪙 ${PROGRESS.VETERAN_GOLD} 선물`));
    else if (notes.includes('restored')) this.time.delayedCall(700, () => this.toastBig('저장이 깨져서 바로 앞 진행으로 되살렸어요'));

    // 처음 한 번은 사용법을 자동으로 보여 준다
    if (!SETTINGS.get('seenHowTo', false) && !CONFIG.DEBUG) this.time.delayedCall(500, () => this.openHowTo());
  }

  // ================= 위 띠 =================
  buildTopBar() {
    const { WIDTH } = CONFIG;
    const D = 100;
    this.add.rectangle(0, 0, WIDTH, 104, 0x161a33, 0.96).setOrigin(0).setDepth(D);
    this.add.rectangle(0, 104, WIDTH, 4, 0x0b0e1a, 1).setOrigin(0).setDepth(D);
    // 이름 (누르면 바꾸기)
    this.nameText = this.add.text(18, 52, '', {
      fontFamily: CONFIG.FONT, fontSize: '25px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 5,
      backgroundColor: '#2a2f5599', padding: { x: 12, y: 8 },
    }).setOrigin(0, 0.5).setDepth(D + 1).setInteractive({ useHandCursor: true });
    this.refreshName();
    this.nameText.on('pointerup', () => this.askName());
    // 트로피 · 골드 칩
    this.trophyChip = this.chip(355, 52, 0xffd23f, '🏆');
    this.goldChip = this.chip(520, 52, 0xffc93c, '🪙');
    this.refreshChips();
    // 설정
    const gear = this.add.text(WIDTH - 46, 52, '⚙️', { fontSize: '44px' }).setOrigin(0.5).setDepth(D + 1).setInteractive({ useHandCursor: true });
    gear.on('pointerup', () => { SOUND.play(this, 'ui_click'); this.openSettings(); });
  }

  chip(x, y, color, icon) {
    const c = this.add.container(x, y).setDepth(101);
    const g = this.add.graphics();
    g.fillStyle(0x0b0e1a, 0.9);
    g.fillRoundedRect(-70, -26, 140, 52, 26);
    g.lineStyle(3, color, 0.8);
    g.strokeRoundedRect(-70, -26, 140, 52, 26);
    const i = this.add.text(-48, 0, icon, { fontSize: '28px' }).setOrigin(0.5);
    const t = this.add.text(12, 0, '0', {
      fontFamily: CONFIG.FONT, fontSize: '28px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 5,
    }).setOrigin(0.5);
    c.add([g, i, t]);
    c.text = t;
    return c;
  }

  refreshChips() {
    const fit = (t, s) => { t.setText(s); t.setScale(t.width > 90 ? 90 / t.width : 1); };
    fit(this.trophyChip.text, String(this.P.trophies));
    fit(this.goldChip.text, String(this.P.gold));
  }

  refreshName() {
    const n = PROFILE.name();
    this.nameText.setText(n ? `👤 ${n} ✎` : '👤 이름 정하기');
    this.nameText.setScale(this.nameText.width > 250 ? 250 / this.nameText.width : 1);
  }

  askName() {
    let open = true;
    const box = PROFILE.ask(this, {
      title: PROFILE.name() ? '이름 바꾸기' : '이름 정하기',
      done: () => { open = false; this.refreshName(); },
      onCancel: () => { open = false; },
    });
    this.track({ close: () => { open = false; box.close(); }, get open() { return open; } });
  }

  // ================= 아래 탭 =================
  buildTabBar() {
    const { WIDTH, HEIGHT } = CONFIG;
    const D = 100;
    const top = 1160;
    this.add.rectangle(0, top, WIDTH, HEIGHT - top, 0x161a33, 0.98).setOrigin(0).setDepth(D);
    this.add.rectangle(0, top, WIDTH, 4, 0x0b0e1a, 1).setOrigin(0).setDepth(D);
    const defs = { cards: ['🃏', '카드'], home: ['⚔️', '전투'], road: ['🏆', '트로피 길'] };
    this.tabBtns = {};
    this.TABS.forEach((t, i) => {
      const x = (WIDTH / 3) * (i + 0.5);
      const c = this.add.container(x, top + 60).setDepth(D + 1);
      const g = this.add.graphics();
      const icon = this.add.text(0, -14, defs[t][0], { fontSize: '40px' }).setOrigin(0.5);
      const label = this.add.text(0, 34, defs[t][1], {
        fontFamily: CONFIG.FONT, fontSize: '24px', fontStyle: 'bold', color: '#c9cfe8', stroke: '#1d1f33', strokeThickness: 4,
      }).setOrigin(0.5);
      const hit = this.add.rectangle(0, 0, WIDTH / 3, 120, 0x000000, 0).setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => { if (this.tab !== t) { SOUND.play(this, 'ui_click'); this.setTab(t); } });
      c.add([g, icon, label, hit]);
      c.g = g;
      c.icon = icon;
      c.label = label;
      this.tabBtns[t] = c;
    });
  }

  setTab(t, instant = false) {
    if (!this.pages[t]) t = 'home';
    const { WIDTH } = CONFIG;
    const idx = this.TABS.indexOf(t);
    const prev = this.tab;
    this.tab = t;
    this.TABS.forEach((k, i) => {
      const page = this.pages[k];
      const x = (i - idx) * WIDTH;
      this.tweens.killTweensOf(page);
      if (instant) page.x = x;
      else this.tweens.add({ targets: page, x, duration: 220, ease: 'Cubic.easeOut' });
      page.setVisible(true);
      // 다 밀린 뒤에는 안 보이는 페이지를 숨겨서 눌리지 않게
      if (k !== t) this.time.delayedCall(instant ? 0 : 230, () => { if (this.tab !== k) page.setVisible(false); });
      const b = this.tabBtns[k];
      const on = k === t;
      b.g.clear();
      if (on) {
        b.g.fillStyle(0x2e3566, 1);
        b.g.fillRoundedRect(-WIDTH / 6 + 10, -52, WIDTH / 3 - 20, 104, 22);
        b.g.lineStyle(4, 0xffd23f, 1);
        b.g.strokeRoundedRect(-WIDTH / 6 + 10, -52, WIDTH / 3 - 20, 104, 22);
      }
      b.label.setColor(on ? '#ffd23f' : '#9aa3cc');
      b.icon.setScale(on ? 1.12 : 0.92).setAlpha(on ? 1 : 0.75);
    });
    if (t === 'road' && prev !== 'road') this.scrollRoadToNow();
  }

  // ================= 홈 =================
  buildHome(page) {
    const { WIDTH } = CONFIG;
    const P = this.P;
    // 아레나 판
    const px = 40;
    const py = 124;
    const pw = WIDTH - 80;
    const ph = 486;
    const img = this.add.image(px, py, 'arena_bg').setOrigin(0);
    const s = pw / img.width;
    img.setScale(s);
    const cropH = ph / s;
    const cropY = Math.max(0, (img.height - cropH) / 2);
    img.setCrop(0, cropY, img.width, cropH);
    img.y = py - cropY * s;
    const frame = this.add.graphics();
    frame.fillStyle(0x0b0e1a, 0.25);
    frame.fillRect(px, py, pw, ph);
    frame.lineStyle(8, 0x161a33, 1);
    frame.strokeRoundedRect(px, py, pw, ph, 14);
    frame.lineStyle(3, 0xffd23f, 0.7);
    frame.strokeRoundedRect(px + 6, py + 6, pw - 12, ph - 12, 10);
    page.add([img, frame]);

    // 용병들 (거인, 궁수 뒤 / 검사 앞)
    const glow = this.add.graphics();
    glow.fillStyle(0xffd23f, 0.2);
    glow.fillEllipse(WIDTH / 2, py + 392, 500, 70);
    page.add(glow);
    const hero = (key, x, y, w, delay) => {
      const h = this.add.image(x, y, UNITS[key].art).setOrigin(0.5, 1);
      h.setScale(w / h.width);
      this.tweens.add({ targets: h, y: y - 9, duration: 1100, delay, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      page.add(h);
    };
    hero('giant', 185, py + 396, 168, 200);
    hero('archer', 540, py + 396, 140, 400);
    hero('swordsman', WIDTH / 2, py + 410, 180, 0);

    const logo = this.add.text(WIDTH / 2, py + 66, '랜덤 로얄', {
      fontFamily: CONFIG.FONT, fontSize: '84px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 13,
    }).setOrigin(0.5);
    logo.setShadow(0, 6, '#000000', 0, true, true);
    this.tweens.add({ targets: logo, scale: 1.04, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const arena = PROGRESS.arena();
    const rib = this.add.graphics();
    rib.fillStyle(0x3b82f6, 1);
    rib.fillRoundedRect(WIDTH / 2 - 200, py + 118, 400, 50, 25);
    rib.lineStyle(4, 0x1d1f33, 1);
    rib.strokeRoundedRect(WIDTH / 2 - 200, py + 118, 400, 50, 25);
    const arenaText = this.add.text(WIDTH / 2, py + 143, `아레나 ${arena.n} · ${arena.name}`, {
      fontFamily: CONFIG.FONT, fontSize: '30px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 5,
    }).setOrigin(0.5);
    page.add([logo, rib, arenaText]);

    // 다음 열림까지 진행 바
    const next = PROGRESS.nextRoad();
    const barX = px + 40;
    const barW = pw - 80;
    const barY = py + 446;
    const bar = this.add.graphics();
    bar.fillStyle(0x0b0e1a, 0.85);
    bar.fillRoundedRect(barX - 4, barY - 24, barW + 8, 48, 24);
    if (next) {
      const prevAt = [...CONFIG.ROAD].reverse().find((r) => r.at <= P.trophies);
      const from = prevAt ? prevAt.at : 0;
      const k = Phaser.Math.Clamp((P.trophies - from) / Math.max(1, next.at - from), 0, 1);
      bar.fillStyle(0xffb020, 1);
      if (k > 0) bar.fillRoundedRect(barX, barY - 20, Math.max(40, barW * k), 40, 20);
    }
    const label = next ? `🏆 ${P.trophies} / ${next.at}  ·  다음: ${this.roadLabel(next)}` : `🏆 ${P.trophies} · 트로피 길을 모두 지났어요!`;
    const barText = this.add.text(WIDTH / 2, barY, label, {
      fontFamily: CONFIG.FONT, fontSize: '25px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 5,
    }).setOrigin(0.5);
    if (barText.width > barW - 20) barText.setScale((barW - 20) / barText.width);
    page.add([bar, barText]);

    // 버튼
    page.add(createButton(this, WIDTH / 2, 700, 480, 130, '전투', () => this.startBattle(), 0xf0a81c));
    page.add(createButton(this, 255, 852, 330, 92, '친구와 대결', () => this.startDuel(), 0xe8773a));
    page.add(createButton(this, 552, 852, 210, 92, '연습', () => this.openPractice(), 0x4c7cf0));
    page.add(this.add.text(552, 912, '트로피 변화 없음', {
      fontFamily: CONFIG.FONT, fontSize: '19px', color: '#8a93b8',
    }).setOrigin(0.5));

    // 알림 줄
    const lines = [];
    const recent = PROFILE.recent(1)[0];
    if (recent) lines.push(`최근 친구 대결: ${recent.name || '친구'} ${recent.w}승 ${recent.l}패${recent.d ? ` ${recent.d}무` : ''}`);
    else lines.push('친구에게 방 코드를 보내 함께 대결해 보세요');
    lines.push(`연 카드 ${PROGRESS.cardCount()} / ${CONFIG.CARD_UNLOCKS.length}장 · 혼자 하기 ${P.solo.w}승 ${P.solo.l}패`);
    const note = this.add.text(WIDTH / 2, 1005, lines.join('\n'), {
      fontFamily: CONFIG.FONT, fontSize: '23px', color: '#c9cfe8', align: 'center', lineSpacing: 10,
    }).setOrigin(0.5);
    if (note.width > 600) note.setScale(600 / note.width);
    page.add(note);

    // 나가기 (오른쪽 아래)
    page.add(createButton(this, WIDTH - 82, 1095, 132, 62, '나가기', () => this.exitApp(), 0x5a5f8a));
  }

  roadLabel(r) {
    if (r.type === 'card') return `${PROGRESS.cardName(r.key)} 열림`;
    if (r.type === 'arena') return `아레나 ${r.arena}`;
    if (r.type === 'title') return `칭호 '${r.title}'`;
    return `골드 ${r.gold}`;
  }

  // ================= 카드 =================
  buildCards(page) {
    const { WIDTH } = CONFIG;
    const all = CONFIG.CARD_UNLOCKS;
    page.add(this.add.text(WIDTH / 2, 150, `카드 모음  ${PROGRESS.cardCount()} / ${all.length}`, {
      fontFamily: CONFIG.FONT, fontSize: '42px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 8,
    }).setOrigin(0.5));
    page.add(this.add.text(WIDTH / 2, 196, '카드를 누르면 자세히 볼 수 있어요. 덱은 매판 새로 뽑아요!', {
      fontFamily: CONFIG.FONT, fontSize: '21px', color: '#9aa3cc',
    }).setOrigin(0.5));
    const w = 140;
    all.forEach((u, i) => {
      const x = WIDTH / 2 + ((i % 3) - 1) * 215;
      const y = 322 + Math.floor(i / 3) * 232;
      page.add(this.cardCell(u, x, y, w));
    });
  }

  // 카드 한 칸: 연 카드 = 카드 + 레벨 색 테두리 + Lv 배지 / 안 연 카드 = 자물쇠 그림 + 이름 + "🏆 N에서 열림"
  cardCell(u, x, y, w) {
    const lv = PROGRESS.level(u.key);
    let c;
    if (lv && UNITS[u.key]) {
      c = createCardView(this, x, y, u.key, w);
      const col = CONFIG.LEVEL_COLORS[lv - 1];
      const g = this.add.graphics();
      g.lineStyle(6, col, 1);
      g.strokeRoundedRect(-w / 2 - 5, -c.cardH / 2 - 5, w + 10, c.cardH + 10, 18);
      const badge = this.add.graphics();
      badge.fillStyle(col, 1);
      badge.fillRoundedRect(-34, c.cardH / 2 - 8, 68, 32, 16);
      badge.lineStyle(3, 0x1d1f33, 1);
      badge.strokeRoundedRect(-34, c.cardH / 2 - 8, 68, 32, 16);
      const bt = this.add.text(0, c.cardH / 2 + 8, `Lv.${lv}`, {
        fontFamily: CONFIG.FONT, fontSize: '21px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 4,
      }).setOrigin(0.5);
      c.add([g, badge, bt]);
    } else {
      c = this.add.container(x, y);
      const LL = ART.placement('card_locked');
      const k = w / 200;
      const img = ART.fitWidth(this.add.image(0, LL.y * k, 'card_locked'), w * LL.width);
      const name = this.add.text(0, -88 * k, PROGRESS.cardName(u.key), {
        fontFamily: CONFIG.FONT, fontSize: '22px', fontStyle: 'bold', color: '#c9cfe8', stroke: '#1d1f33', strokeThickness: 4,
      }).setOrigin(0.5);
      if (name.width > w * 0.86) name.setScale((w * 0.86) / name.width);
      const at = this.add.text(0, LL.labelY * k, `🏆 ${u.at}에서 열림`, {
        fontFamily: CONFIG.FONT, fontSize: '17px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 4,
      }).setOrigin(0.5);
      if (at.width > w * 0.8) at.setScale((w * 0.8) / at.width);
      c.add([img, name, at]);
      c.cardH = img.displayHeight;
    }
    const hit = this.add.rectangle(0, 0, w + 10, (c.cardH || 204) + 10, 0x000000, 0).setInteractive({ useHandCursor: true });
    hit.on('pointerup', () => { SOUND.play(this, 'ui_click'); this.openCard(u); });
    c.add(hit);
    return c;
  }

  openCard(u) {
    const { WIDTH } = CONFIG;
    const lv = PROGRESS.level(u.key);
    const def = UNITS[u.key];
    const box = this.track(panelBox(this, { w: 620, h: 860, title: PROGRESS.cardName(u.key) }));
    const top = box.top;
    if (def) {
      const card = createCardView(this, WIDTH / 2, top + 290, u.key, 250, true);
      if (!lv) card.setAlpha(0.55);
      box.c.add(card);
      const range = def.projectile ? `사거리 ${def.range}` : '근접';
      const tags = [def.flying ? '하늘을 날아요' : '', def.splash ? '범위 공격' : '', def.count ? `${def.count}마리` : '', def.targets === 'tower' ? '탑만 공격' : ''].filter(Boolean).join(' · ');
      const lines = [
        lv ? `레벨 ${lv} / ${CONFIG.LEVEL_MAX}` : `🏆 ${u.at}에서 열려요`,
        `체력 ${def.hp} · 공격 ${def.damage} · 에너지 ${def.cost}`,
        `공격 간격 ${def.attackInterval}초 · ${range}`,
      ];
      if (tags) lines.push(tags);
      box.c.add(this.add.text(WIDTH / 2, top + 560, lines.join('\n'), {
        fontFamily: CONFIG.FONT, fontSize: '26px', color: '#ffffff', align: 'center', lineSpacing: 10,
      }).setOrigin(0.5, 0));
    } else {
      const LL = ART.placement('card_locked');
      const img = ART.fitWidth(this.add.image(WIDTH / 2, top + 290, 'card_locked'), 250 * LL.width);
      const arena = CONFIG.ARENAS.slice().reverse().find((a) => u.at >= a.from);
      box.c.add(img);
      box.c.add(this.add.text(WIDTH / 2, top + 590, `아레나 ${arena.n}(${arena.name})에서 만날 새 카드예요\n🏆 ${u.at}에서 열려요`, {
        fontFamily: CONFIG.FONT, fontSize: '26px', color: '#ffffff', align: 'center', lineSpacing: 10,
      }).setOrigin(0.5, 0));
    }
    // 업그레이드 자리 (4단계에서 열림)
    const up = createButton(this, WIDTH / 2, box.bottom - 80, 420, 86, '업그레이드', () => {}, 0x2fbf71);
    up.setEnabled(false);
    box.c.add(up);
    box.c.add(this.add.text(WIDTH / 2, box.bottom - 140, '카드 레벨 올리기는 다음 업데이트에서 열려요', {
      fontFamily: CONFIG.FONT, fontSize: '21px', color: '#8a93b8',
    }).setOrigin(0.5));
  }

  // ================= 트로피 길 =================
  buildRoad(page) {
    const { WIDTH } = CONFIG;
    const P = this.P;
    page.add(this.add.text(WIDTH / 2, 150, '트로피 길', {
      fontFamily: CONFIG.FONT, fontSize: '42px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 8,
    }).setOrigin(0.5));
    const a = PROGRESS.arena();
    page.add(this.add.text(WIDTH / 2, 196, `지금 🏆 ${P.trophies} · 아레나 ${a.n} ${a.name}`, {
      fontFamily: CONFIG.FONT, fontSize: '23px', color: '#c9cfe8',
    }).setOrigin(0.5));

    // 길 (끌어서 위아래로)
    const viewTop = 226;
    const viewBottom = 1150;
    this.roadView = { top: viewTop, bottom: viewBottom };
    const list = this.add.container(0, viewTop);
    page.add(list);
    const rowH = 104;
    let y = 30;
    const now = P.trophies;
    let nowY = null;
    // 세로 줄
    const line = this.add.graphics();
    list.add(line);
    const rows = [];
    CONFIG.ROAD.forEach((r) => {
      if (nowY === null && r.at > now) {
        nowY = y;
        rows.push(this.roadNowMarker(y, now));
        y += 56;
      }
      rows.push(this.roadRow(r, y + rowH / 2 - 8, now));
      y += rowH;
    });
    if (nowY === null) { nowY = y; rows.push(this.roadNowMarker(y, now)); y += 56; }
    line.lineStyle(10, 0x2e3566, 1);
    line.lineBetween(118, 20, 118, y - 20);
    list.add(rows);
    this.roadList = list;
    this.roadHeight = y + 30;
    this.roadNowY = nowY;

    // 보이는 곳만 그리기 (가림막)
    const shape = this.make.graphics({ add: false });
    shape.fillStyle(0xffffff);
    shape.fillRect(0, viewTop, WIDTH, viewBottom - viewTop);
    list.setMask(shape.createGeometryMask());

    // 끌어서 움직이기 / 휠
    const zone = this.add.rectangle(WIDTH / 2, (viewTop + viewBottom) / 2, WIDTH, viewBottom - viewTop, 0x000000, 0).setInteractive();
    page.addAt(zone, 0);
    let drag = null;
    zone.on('pointerdown', (p) => { drag = { y: p.y, from: list.y }; });
    this.input.on('pointermove', (p) => { if (drag && p.isDown) this.setRoadY(drag.from + (p.y - drag.y)); });
    this.input.on('pointerup', () => { drag = null; });
    this.input.on('wheel', (p, objs, dx, dy) => { if (this.tab === 'road') this.setRoadY(list.y - dy); });
  }

  setRoadY(y) {
    const { top, bottom } = this.roadView;
    const min = Math.min(top, bottom - this.roadHeight);
    this.roadList.y = Phaser.Math.Clamp(y, min, top);
  }

  scrollRoadToNow() {
    this.setRoadY(this.roadView.top - (this.roadNowY - 160));
  }

  roadNowMarker(y, now) {
    const { WIDTH } = CONFIG;
    const c = this.add.container(0, y + 28);
    const g = this.add.graphics();
    g.fillStyle(0xffd23f, 1);
    g.fillRoundedRect(60, -20, WIDTH - 120, 40, 20);
    const t = this.add.text(WIDTH / 2, 0, `▶ 지금 여기 · 🏆 ${now}`, {
      fontFamily: CONFIG.FONT, fontSize: '24px', fontStyle: 'bold', color: '#1d1f33',
    }).setOrigin(0.5);
    c.add([g, t]);
    return c;
  }

  roadRow(r, y, now) {
    const { WIDTH } = CONFIG;
    const reached = now >= r.at;
    const got = this.P.road.includes(r.at);
    const c = this.add.container(0, y);
    const g = this.add.graphics();
    // 칸 (아레나 문은 넓고 진하게)
    const isArena = r.type === 'arena';
    g.fillStyle(isArena ? 0x2b3a7a : 0x1d2140, reached ? 1 : 0.85);
    g.fillRoundedRect(170, -42, WIDTH - 210, 84, 18);
    g.lineStyle(4, isArena ? 0xffd23f : reached ? 0x2fbf71 : 0x3b4270, 1);
    g.strokeRoundedRect(170, -42, WIDTH - 210, 84, 18);
    // 트로피 동그라미
    g.fillStyle(reached ? 0xffb020 : 0x2e3566, 1);
    g.fillCircle(118, 0, 40);
    g.lineStyle(4, 0x1d1f33, 1);
    g.strokeCircle(118, 0, 40);
    const at = this.add.text(118, 0, String(r.at), {
      fontFamily: CONFIG.FONT, fontSize: '26px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 5,
    }).setOrigin(0.5);
    c.add([g, at]);
    // 받을 것
    let icon = null;
    if ((r.type === 'card' || r.type === 'arena') && UNITS[r.key]) {
      icon = this.add.image(220, 0, UNITS[r.key].art);
      icon.setScale(Math.min(64 / icon.width, 64 / icon.height));
    } else {
      icon = this.add.text(220, 0, { card: '🃏', arena: '🏟️', title: '👑', gold: '🪙' }[r.type], { fontSize: '40px' }).setOrigin(0.5);
    }
    let title = this.roadLabel(r);
    let sub = '';
    if (r.type === 'arena') { title = `아레나 ${r.arena} · ${CONFIG.ARENAS[r.arena - 1].name}`; sub = `${PROGRESS.cardName(r.key)} 열림`; }
    if (r.type === 'title') sub = `🪙 ${r.gold}`;
    const t = this.add.text(270, sub ? -14 : 0, title, {
      fontFamily: CONFIG.FONT, fontSize: '27px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 4,
    }).setOrigin(0, 0.5);
    c.add([icon, t]);
    if (sub) c.add(this.add.text(270, 20, sub, { fontFamily: CONFIG.FONT, fontSize: '21px', color: '#c9cfe8' }).setOrigin(0, 0.5));
    const state = got ? '받음 ✓' : reached ? '받기 준비 중' : '🔒';
    c.add(this.add.text(WIDTH - 60, 0, state, {
      fontFamily: CONFIG.FONT, fontSize: '22px', fontStyle: 'bold', color: got ? '#7ee2a8' : reached ? '#ffd23f' : '#8a93b8',
    }).setOrigin(1, 0.5));
    if (!reached) c.setAlpha(0.8);
    return c;
  }

  // ================= 설정 =================
  openSettings() {
    const { WIDTH } = CONFIG;
    const box = this.track(panelBox(this, { w: 640, h: 1000, title: '설정' }));
    this.settingsBox = box;
    let y = box.top + 140;
    const row = (label, btnLabel, onClick, color) => {
      box.c.add(this.add.text(110, y, label, {
        fontFamily: CONFIG.FONT, fontSize: '30px', fontStyle: 'bold', color: '#ffffff',
      }).setOrigin(0, 0.5));
      const b = createButton(this, WIDTH - 200, y, 210, 74, btnLabel, () => onClick(b), color);
      box.c.add(b);
      y += 96;
      return b;
    };
    const onOff = (on) => (on ? '켜짐' : '꺼짐');
    row('소리', onOff(!SOUND.muted()), (b) => {
      const m = SOUND.toggleMute(this);
      b.label.setText(onOff(!m));
      b.setColor(m ? 0x5a5f72 : 0x2fbf71);
      if (!m) SOUND.play(this, 'ui_click');
    }, SOUND.muted() ? 0x5a5f72 : 0x2fbf71);
    if (HAPTIC.supported) {
      row('진동', onOff(HAPTIC.enabled()), (b) => {
        const on = HAPTIC.toggle();
        b.label.setText(onOff(on));
        b.setColor(on ? 0x2fbf71 : 0x5a5f72);
      }, HAPTIC.enabled() ? 0x2fbf71 : 0x5a5f72);
    }
    row('사용법', '보기', () => { box.close(); this.openHowTo(); }, 0x4c7cf0);
    // 홈 화면에 설치
    const I = window.RR_INSTALL;
    if (I && !I.standalone && !I.installed) {
      if (I.prompt) {
        row('앱으로 설치', '설치', async () => { await I.install(); box.close(); }, 0x9b59d0);
      } else if (I.isIOS) {
        box.c.add(this.add.text(WIDTH / 2, y, 'Safari 공유 버튼 → "홈 화면에 추가"로\n앱처럼 설치할 수 있어요', {
          fontFamily: CONFIG.FONT, fontSize: '23px', color: '#c9cfe8', align: 'center',
        }).setOrigin(0.5));
        y += 96;
      }
    }
    // 진행 백업 코드
    const sep = this.add.graphics();
    sep.lineStyle(3, 0x3b4270, 1);
    sep.lineBetween(100, y - 30, WIDTH - 100, y - 30);
    box.c.add(sep);
    box.c.add(this.add.text(WIDTH / 2, y + 10, '진행 백업 코드', {
      fontFamily: CONFIG.FONT, fontSize: '30px', fontStyle: 'bold', color: '#ffd23f',
    }).setOrigin(0.5));
    y += 80;
    box.c.add(createButton(this, WIDTH / 2 - 135, y, 250, 80, '코드 복사', () => this.showCode(), 0x4c7cf0));
    box.c.add(createButton(this, WIDTH / 2 + 135, y, 250, 80, '코드 넣기', () => this.enterCode(), 0x2fbf71));
    y += 78;
    box.c.add(this.add.text(WIDTH / 2, y, '진행 상황은 이 폰에만 저장돼요.\n코드를 카톡 "나에게"로 보내 두면 되살릴 수 있어요.', {
      fontFamily: CONFIG.FONT, fontSize: '22px', color: '#9aa3cc', align: 'center', lineSpacing: 6,
    }).setOrigin(0.5, 0));
    box.c.add(createButton(this, WIDTH / 2, box.bottom - 70, 260, 80, '나가기', () => { box.close(); this.exitApp(); }, 0x5a5f8a));
  }

  // 코드 복사: 코드를 보여 주고 클립보드에 넣는다
  async showCode() {
    const { WIDTH } = CONFIG;
    const code = PROGRESS.encode();
    const box = this.track(panelBox(this, { w: 620, h: 560, title: '진행 백업 코드', depth: 6300 }));
    const t = this.add.text(WIDTH / 2, box.top + 190, code, {
      fontFamily: 'monospace', fontSize: '30px', fontStyle: 'bold', color: '#ffd23f', backgroundColor: '#0f1328',
      padding: { x: 16, y: 14 }, align: 'center', wordWrap: { width: 520, useAdvancedWrap: true },
    }).setOrigin(0.5);
    if (t.width > 560) t.setScale(560 / t.width);
    const msg = this.add.text(WIDTH / 2, box.top + 320, '복사하는 중…', {
      fontFamily: CONFIG.FONT, fontSize: '24px', color: '#c9cfe8', align: 'center', lineSpacing: 6,
    }).setOrigin(0.5);
    box.c.add([t, msg]);
    box.c.add(createButton(this, WIDTH / 2, box.bottom - 70, 260, 80, '닫기', () => box.close(), 0x5a5f8a));
    const ok = await copyText(code);
    if (box.open) msg.setText(ok ? '복사했어요! 카톡 "나에게 보내기"에\n붙여 넣어 두세요.' : '복사가 안 돼요. 위 코드를 길게 눌러\n직접 적어 두세요.');
  }

  // 코드 넣기: 맞는 코드면 "지금 진행을 덮어씁니다" 확인 뒤 되살린다
  enterCode() {
    const box = textInputBox(this, {
      title: '코드 넣기',
      sub: '복사해 둔 진행 백업 코드를 붙여 넣으세요',
      placeholder: 'RR1-…',
      hint: '예: RR1-0-0-12C-111-0-0-0-0-0-…',
      okLabel: '넣기',
      onOk: (v) => {
        const s = PROGRESS.decode(v);
        if (!s) return '코드가 맞지 않아요. 한 글자도 빠지지 않았는지 봐 주세요';
        this.time.delayedCall(10, () => {
          this.track(confirmBox(this, {
            title: '지금 진행을 덮어씁니다',
            sub: `🏆 ${s.trophies} · 🪙 ${s.gold} · 카드 ${Object.keys(s.cards).length}장으로 바뀌어요.\n지금 진행은 사라져요.`,
            okLabel: '덮어쓰기',
            cancelLabel: '그만두기',
            onOk: () => {
              if (PROGRESS.importCode(v)) {
                this.scene.restart({ tab: 'home', toast: '진행을 되살렸어요' });
              }
            },
          }));
        });
        return null;
      },
    });
    this.track(box);
  }

  // ================= 공통 =================
  // 창을 기억해 두고 뒤로 가기로 닫는다
  track(box) {
    this.popups.push(box);
    return box;
  }

  toastBig(msg) {
    const t = quickToast(this, msg, 640);
    t.setFontSize(30);
    return t;
  }

  openHowTo() {
    if (this.scene.isActive('HowTo')) return;
    this.scene.launch('HowTo');
  }

  // 연습: 난이도를 고르고 시작 (트로피 변화 없음)
  openPractice() {
    const { WIDTH } = CONFIG;
    const levels = Object.keys(CONFIG.AI.LEVELS);
    const h = 320 + levels.length * 100;
    const box = this.track(panelBox(this, { w: 560, h, title: '연습' }));
    box.c.add(this.add.text(WIDTH / 2, box.top + 120, '난이도를 골라 연습해요.\n트로피는 바뀌지 않아요.', {
      fontFamily: CONFIG.FONT, fontSize: '25px', color: '#c9cfe8', align: 'center', lineSpacing: 6,
    }).setOrigin(0.5));
    const cur = SETTINGS.level();
    levels.forEach((k, i) => {
      const b = createButton(this, WIDTH / 2, box.top + 240 + i * 100, 360, 84, CONFIG.AI.LEVELS[k].label, () => {
        SETTINGS.set('difficulty', k);
        box.close();
        this.startPractice(k);
      }, k === cur ? 0x2fbf71 : 0x3a4170);
      box.c.add(b);
    });
  }

  // 안드로이드 뒤로 가기: 창 닫기 → 홈 탭으로 → 한 번 더 누르면 종료
  onBack() {
    this.popups = this.popups.filter((b) => b.open);
    if (this.backBox && this.backBox.open) { this.backBox.close(); BACKNAV.arm(); return; }
    const top = this.popups.pop();
    if (top) { top.close(); BACKNAV.arm(); return; }
    if (this.tab !== 'home') { this.setTab('home'); BACKNAV.arm(); return; }
    quickToast(this, '한 번 더 누르면 종료됩니다', 1030);
    this.time.delayedCall(2000, () => BACKNAV.arm()); // 2초가 지나면 다시 받기
  }

  // 나가기 버튼: 앱 닫기를 시도하고, 안 되면 나가는 방법 안내
  exitApp() {
    BACKNAV.tryClose(() => {
      const sub = BACKNAV.isIOS
        ? '화면 아래에서 위로 밀어\n홈 화면으로 나가세요.'
        : BACKNAV.isAndroid
          ? '뒤로 가기를 한 번 누르거나\n홈 버튼으로 나가세요.'
          : '브라우저 탭이나 창을 닫아 주세요.';
      this.backBox = confirmBox(this, { title: '앱을 직접 닫을 수 없어요', sub, okLabel: '알겠어요', cancelLabel: null, okColor: 0x4c7cf0 });
    });
  }

  // "전투": 지금 아레나 기준 (아레나 1 = 컴퓨터 쉬움). 트로피 증감은 3단계에서
  startBattle() {
    this.scene.stop('HowTo');
    const byArena = { 1: 'easy', 2: 'normal', 3: 'normal' };
    goScene(this, 'Draft', { levelKey: byArena[PROGRESS.arena().n] || 'easy', practice: false });
  }

  startPractice(k) {
    this.scene.stop('HowTo');
    goScene(this, 'Draft', { levelKey: k, practice: true });
  }

  startDuel() {
    this.scene.stop('HowTo');
    goScene(this, 'Lobby');
  }
}
