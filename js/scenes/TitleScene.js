// 로비 (씬 이름은 예전처럼 'Title': 다른 화면들이 이 이름으로 돌아온다).
//   위 띠      이름 · 🏆 트로피 · 🪙 골드 · ⚙ 설정
//   아래 탭    [카드] [전투(홈)] [트로피 길] — 씬을 나누지 않고 이 씬 안의 페이지 3개를 옆으로 민다
//   홈         아레나 판(아레나 이름, 다음 열림까지 진행 바) · 전투 · 친구와 대결 · 연습 · 알림 줄 · 앱 설치 · 나가기
//   카드       카드 12장 (연 카드는 레벨 테두리, 안 연 카드는 자물쇠와 "🏆 N에서 열림"). 누르면 자세히
//   트로피 길  칸 목록과 받을 것. 넘은 골드·칭호 칸은 "받기" (받을 것이 있으면 탭에 빨간 점)
//   설정 창    소리 · 진동 · 사용법 · 앱으로 설치 · 진행 백업 코드 · 나가기 · 버전
// 안드로이드 뒤로 가기: 창이 열려 있으면 닫기 → 카드·트로피 길이면 홈 → 홈이면 "한 번 더 누르면 종료됩니다"
// 로비에 들어올 때 차례로 보여 주는 것 (arrival): 판에서 바로 받은 골드의 동전 → 승리 상자(눌러서 열기)
//   → 새 아레나! → 새 카드! (저장은 판이 끝날 때 이미 됐다. 여기서는 보여 주기만, 상자 골드만 열 때 들어감)
class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  init(data) {
    this.startTab = (data && data.tab) || 'home';
    this.startToast = (data && data.toast) || null;
  }

  create() {
    SCREEN.fit(this); // 폰 비율만큼 늘어난 화면에서 기준 화면(720x1280)을 가운데로 (js/screen.js)
    const { WIDTH, HEIGHT } = CONFIG;
    fadeInScene(this);
    this.P = PROGRESS.get();
    this.popups = []; // 열린 창 (뒤로 가기로 위에서부터 닫는다)
    this.backBox = null;
    // 로비에 들어올 때 보여 줄 것: 위 띠 골드는 동전이 날아와 닿을 때 올라간다
    const gain = PROGRESS.takeGain();
    const news = PROGRESS.takeNews();
    this.shownGold = this.P.gold - gain;

    // 배경: 지금 아레나 그림을 깔고 어둡게
    this.arenaKey = ART.arenaBg(this, PROGRESS.arena().n);
    const bg = this.add.image(WIDTH / 2, SCREEN.TOP + SCREEN.H / 2, this.arenaKey);
    bg.setScale(Math.max(WIDTH / bg.width, SCREEN.H / bg.height));
    this.add.rectangle(0, SCREEN.TOP, WIDTH, SCREEN.H, 0x0b0e1a, 0.7).setOrigin(0);

    // 폰이 길면 위 띠는 화면 맨 위(노치 아래), 아래 탭은 맨 아래(홈 막대 위)로 붙이고 가운데 내용을 늘린다
    this.T = SCREEN.SAFE_TOP;             // 위 띠가 시작하는 y (기준 화면이면 0)
    this.B = SCREEN.SAFE_BOTTOM;          // 아래 탭이 끝나는 y (기준 화면이면 1280)
    this.EXT = this.B - this.T - HEIGHT;  // 기준보다 더 생긴 세로 (홈 내용 사이에 나눠 쓴다)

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
    this.onInstallable = () => {
      this.refreshInstall();
      if (this.settingsBox && this.settingsBox.open) { this.settingsBox.close(); this.openSettings(); }
    };
    window.addEventListener('rr-installable', this.onInstallable);
    this.events.once('shutdown', () => window.removeEventListener('rr-installable', this.onInstallable));

    SOUND.ensureMusic(this);
    SOUND.music(this, 'music_menu');
    PROGRESS.persist();

    const arrival = gain > 0 || this.P.chests.length > 0 || news.length > 0;
    if (arrival) this.time.delayedCall(420, () => this.arrive(gain, news));

    // 이번에 불러오며 생긴 일 알림 (한 번만)
    const notes = PROGRESS.takeNotes();
    if (this.startToast) this.time.delayedCall(300, () => this.toastBig(this.startToast));
    else if (notes.includes('veteran')) this.time.delayedCall(700, () => this.toastBig(`그동안 함께해 줘서 고마워요!\n🪙 ${PROGRESS.VETERAN_GOLD} 선물`));
    else if (notes.includes('restored')) this.time.delayedCall(700, () => this.toastBig('저장이 깨져서 바로 앞 진행으로 되살렸어요'));

    // 카카오톡 등에서 크롬으로 막 넘어왔으면: 사용법보다 먼저 "앱 설치" 버튼을 알려 준다 (사용법은 다음에 열 때)
    const I = window.RR_INSTALL;
    const installHint = !!(I && I.fromInApp && I.canShow());
    if (installHint) {
      I.fromInApp = false;
      // 처음 받는 골드 동전 같은 도착 연출이 있으면 그 뒤에
      this.time.delayedCall(arrival ? 2600 : 600, () => {
        if (this.popups.some((b) => b.open) || this.tab !== 'home') return;
        const iy = this.installBtn.y - 95;
        const t = this.add.text(262, iy, '👇 여기를 누르면 폰에 앱으로 설치돼요', {
          fontFamily: CONFIG.FONT, fontSize: '26px', fontStyle: 'bold', color: '#ffffff', backgroundColor: '#6b3fa0ee',
          padding: { x: 18, y: 10 }, align: 'center',
        }).setOrigin(0.5);
        this.pages.home.add(t); // 홈 탭과 함께 움직인다
        if (t.width > 640) t.setScale(640 / t.width);
        t.setX(Math.max(t.displayWidth / 2 + 16, 262));
        this.tweens.add({ targets: t, y: iy - 8, duration: 500, yoyo: true, repeat: 7, ease: 'Sine.easeInOut', onComplete: () => this.tweens.add({ targets: t, alpha: 0, duration: 300, onComplete: () => t.destroy() }) });
        this.installBtn.once('destroy', () => t.destroy());
      });
    }
    // 처음 연 사람: 사용법 대신 첫 판 길잡이를 권한다 (RR-15). 이미 하던 사람은 예전처럼 사용법을 한 번
    if (!CONFIG.DEBUG && !arrival && !installHint) {
      if (!PROGRESS.tutorialDone() && !SETTINGS.get('tutOffered', false)) this.time.delayedCall(500, () => this.offerTutorial());
      else if (!SETTINGS.get('seenHowTo', false) && PROGRESS.tutorialDone()) this.time.delayedCall(500, () => this.openHowTo());
    }
  }

  // ================= 위 띠 =================
  buildTopBar() {
    const { WIDTH } = CONFIG;
    const D = 100;
    const T = this.T;
    const y = T + 52;
    // 띠는 화면 맨 위(노치 뒤)까지 칠하고, 글자·버튼은 안전 영역 안에
    this.add.rectangle(0, SCREEN.TOP, WIDTH, T + 104 - SCREEN.TOP, 0x161a33, 0.96).setOrigin(0).setDepth(D);
    this.add.rectangle(0, T + 104, WIDTH, 4, 0x0b0e1a, 1).setOrigin(0).setDepth(D);
    // 이름 (누르면 바꾸기)
    this.nameText = this.add.text(18, y, '', {
      fontFamily: CONFIG.FONT, fontSize: '25px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 5,
      backgroundColor: '#2a2f5599', padding: { x: 12, y: 8 },
    }).setOrigin(0, 0.5).setDepth(D + 1).setInteractive({ useHandCursor: true });
    this.refreshName();
    this.nameText.on('pointerup', () => this.askName());
    // 트로피 · 골드 칩
    this.trophyChip = this.chip(355, y, 0xffd23f, 'icon_trophy');
    this.goldChip = this.chip(520, y, 0xffc93c, 'icon_gold');
    this.refreshChips();
    // 설정
    // 설정 톱니: 그림 문자(⚙️)는 폰마다 폭이 달라 오른쪽 끝에서 잘려 보였다(RR-10) → 직접 그린 톱니 단추
    const gear = gearButton(this, WIDTH - 58, y, 28).setDepth(D + 1);
    gear.hit.on('pointerup', () => { SOUND.play(this, 'ui_click'); this.openSettings(); });
  }

  chip(x, y, color, icon) {
    const c = this.add.container(x, y).setDepth(101);
    const g = this.add.graphics();
    g.fillStyle(0x0b0e1a, 0.9);
    g.fillRoundedRect(-70, -26, 140, 52, 26);
    g.lineStyle(3, color, 0.8);
    g.strokeRoundedRect(-70, -26, 140, 52, 26);
    // 아이콘 그림 (icon_trophy / icon_gold, RR-11)
    const i = ART.fitHeight(this.add.image(-46, 0, icon), 38);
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
    fit(this.goldChip.text, String(Math.round(this.shownGold)));
  }

  refreshName() {
    const n = PROFILE.name();
    const who = PROGRESS.titles().length ? '👑' : '👤'; // 트로피 길 끝 칭호를 받으면 왕관
    this.nameText.setText(n ? `${who} ${n} ✎` : `${who} 이름 정하기`);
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
    const top = this.B - 120;
    this.add.rectangle(0, top, WIDTH, SCREEN.BOTTOM - top, 0x161a33, 0.98).setOrigin(0).setDepth(D);
    this.add.rectangle(0, top, WIDTH, 4, 0x0b0e1a, 1).setOrigin(0).setDepth(D);
    const defs = { cards: ['🃏', '카드'], home: ['⚔️', '전투'], road: ['icon_trophy', '트로피 길'] };
    this.tabBtns = {};
    this.TABS.forEach((t, i) => {
      const x = (WIDTH / 3) * (i + 0.5);
      const c = this.add.container(x, top + 60).setDepth(D + 1);
      const g = this.add.graphics();
      const ic = defs[t][0];
      const icon = ic.startsWith('icon_') ? ART.fitHeight(this.add.image(0, -14, ic), 46) : this.add.text(0, -14, ic, { fontSize: '40px', padding: { x: 8, y: 6 } }).setOrigin(0.5);
      icon.baseScale = icon.scaleX;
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
    // 트로피 길 탭의 빨간 점 (받을 보상 수)
    const rb = this.tabBtns.road;
    this.roadDot = this.add.container(46, -40);
    this.roadDot.add(this.add.circle(0, 0, 17, 0xe0403a).setStrokeStyle(4, 0x1d1f33));
    this.roadDot.num = this.add.text(0, -1, '', {
      fontFamily: CONFIG.FONT, fontSize: '21px', fontStyle: 'bold', color: '#ffffff',
    }).setOrigin(0.5);
    this.roadDot.add(this.roadDot.num);
    rb.add(this.roadDot);
    this.refreshDot();
  }

  refreshDot() {
    const n = PROGRESS.claimable().length;
    this.roadDot.setVisible(n > 0);
    this.roadDot.num.setText(String(n));
    this.tweens.killTweensOf(this.roadDot);
    this.roadDot.setScale(1);
    if (n > 0) this.tweens.add({ targets: this.roadDot, scale: 1.18, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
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
      b.icon.setScale((b.icon.baseScale || 1) * (on ? 1.12 : 0.92)).setAlpha(on ? 1 : 0.75);
    });
    if (t === 'road' && prev !== 'road') this.scrollRoadToNow();
  }

  // ================= 홈 =================
  buildHome(page) {
    const { WIDTH } = CONFIG;
    const P = this.P;
    // 늘어난 세로 나누기: 아레나 판 45% · 버튼 사이 15%·15%·10% · 나머지는 아래 (앱 설치 줄은 아래 탭에 붙음)
    const e = Math.max(0, this.EXT);
    const dy = (f) => this.T + Math.round(e * f);
    // 아레나 판
    const px = 40;
    const py = this.T + 124;
    const pw = WIDTH - 80;
    const ph = 486 + Math.round(e * 0.45);
    const pb = py + ph;                         // 판 아래 끝 (용병·진행 바는 아래 끝에 붙인다)
    const hk = Math.min(1.3, 1 + (ph - 486) / 486 * 0.8); // 판이 길어지면 용병도 조금 크게
    const img = this.add.image(px, py, this.arenaKey).setOrigin(0);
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
    // 살아 있는 배경: 판 위쪽에 천천히 흐르는 구름 + 판 가운데 강물 반짝임 (연출만)
    driftClouds(this, { x0: px + 70, x1: px + pw - 70, ys: [py + 200, py + 240], scales: [0.55, 0.42], speed: 10, alpha: 0.55, parent: page });
    riverSparkles(this, { xs: [px + 90, px + 210, px + 330, px + 450, px + 560], y: py + ph * 0.5 + 8, parent: page, spread: 14 });

    // 용병들 (거인, 궁수 뒤 / 검사 앞)
    const glow = this.add.graphics();
    glow.fillStyle(0xffd23f, 0.2);
    glow.fillEllipse(WIDTH / 2, pb - 94, 500 * hk, 70);
    page.add(glow);
    const hero = (key, x, y, w, delay) => {
      const h = this.add.image(x, y, UNITS[key].art).setOrigin(0.5, 1);
      h.setScale((w * hk) / h.width);
      this.tweens.add({ targets: h, y: y - 9, duration: 1100, delay, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      page.add(h);
    };
    hero('giant', 185, pb - 90, 168, 200);
    hero('archer', 540, pb - 90, 140, 400);
    hero('swordsman', WIDTH / 2, pb - 76, 180, 0);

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
    const barY = pb - 40;
    const bar = this.add.graphics();
    bar.fillStyle(0x0b0e1a, 0.85);
    bar.fillRoundedRect(barX - 4, barY - 24, barW + 8, 48, 24);
    const barFill = this.add.graphics();
    const prevAt = [...CONFIG.ROAD].reverse().find((r) => r.at <= P.trophies);
    const fromAt = prevAt ? prevAt.at : 0;
    const labelOf = (t) => (next ? `🏆 ${t} / ${next.at}  ·  다음: ${this.roadLabel(next)}` : `🏆 ${t} · 트로피 길을 모두 지났어요!`);
    const barText = this.add.text(WIDTH / 2, barY, labelOf(P.trophies), {
      fontFamily: CONFIG.FONT, fontSize: '25px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 5,
    }).setOrigin(0.5);
    const fitText = () => barText.setScale(barText.width > barW - 20 ? (barW - 20) / barText.width : 1);
    fitText();
    const drawFill = (t) => {
      barFill.clear();
      if (!next) return;
      const k = Phaser.Math.Clamp((t - fromAt) / Math.max(1, next.at - fromAt), 0, 1);
      barFill.fillStyle(0xffb020, 1);
      if (k > 0) barFill.fillRoundedRect(barX, barY - 20, Math.max(40, barW * k), 40, 20);
      barFill.fillStyle(0xffffff, 0.22);
      if (k > 0) barFill.fillRoundedRect(barX + 6, barY - 16, Math.max(28, barW * k - 12), 9, 4);
    };
    // 진행 바 차오르기 (RR-12): 지난번 로비에서 본 트로피 → 지금 트로피 (같은 칸 안에서 올랐을 때만)
    const seen = SETTINGS.get('seenTrophies', P.trophies);
    const start = seen < P.trophies && seen >= fromAt ? seen : P.trophies;
    drawFill(start);
    if (start < P.trophies) {
      const roll = { t: start };
      barText.setText(labelOf(start));
      this.tweens.add({
        targets: roll, t: P.trophies, delay: 500, duration: 900, ease: 'Cubic.easeOut',
        onUpdate: () => { drawFill(roll.t); barText.setText(labelOf(Math.round(roll.t))); fitText(); },
        onComplete: () => { drawFill(P.trophies); barText.setText(labelOf(P.trophies)); fitText(); SOUND.play(this, 'coin', 0.6); },
      });
    }
    SETTINGS.set('seenTrophies', P.trophies);
    page.add([bar, barFill, barText]);

    // 버튼
    page.add(createButton(this, WIDTH / 2, dy(0.6) + 700, 480, 130, '전투', () => this.startBattle(), 0xf0a81c));
    page.add(createButton(this, 255, dy(0.75) + 852, 330, 92, '친구와 대결', () => this.startDuel(), 0xe8773a));
    page.add(createButton(this, 552, dy(0.75) + 852, 210, 92, '연습', () => this.openPractice(), 0x4c7cf0));
    page.add(this.add.text(552, dy(0.75) + 912, '트로피 변화 없음', {
      fontFamily: CONFIG.FONT, fontSize: '19px', color: '#8a93b8',
    }).setOrigin(0.5));

    // 알림 줄
    const lines = [];
    const recent = PROFILE.recent(1)[0];
    if (recent) lines.push(`최근 친구 대결: ${recent.name || '친구'} ${recent.w}승 ${recent.l}패${recent.d ? ` ${recent.d}무` : ''}`);
    else lines.push('친구에게 방 코드를 보내 함께 대결해 보세요');
    lines.push(`연 카드 ${PROGRESS.cardCount()} / ${CONFIG.CARD_UNLOCKS.length}장 · 혼자 하기 ${P.solo.w}승 ${P.solo.l}패 · 최고 🏆 ${P.best}`);
    const note = this.add.text(WIDTH / 2, dy(0.85) + 1005, lines.join('\n'), {
      fontFamily: CONFIG.FONT, fontSize: '23px', color: '#c9cfe8', align: 'center', lineSpacing: 10,
    }).setOrigin(0.5);
    if (note.width > 600) note.setScale(600 / note.width);
    page.add(note);
    this.homeNote = note;

    // 앱 설치 (크고 눈에 띄게, 설치한 앱 안에서는 숨김) · 나가기 (오른쪽 아래)
    const iy = this.B - 185; // 아래 탭 바로 위 (기준 화면이면 1095)
    this.installGlow = this.add.graphics();
    this.installGlow.lineStyle(8, 0xd8a8ff, 1);
    this.installGlow.strokeRoundedRect(262 - 222, iy - 46, 444, 96, 26);
    this.tweens.add({ targets: this.installGlow, alpha: 0.15, duration: 850, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.installBtn = createButton(this, 262, iy, 420, 80, '앱 설치', () => this.installApp(), 0x9b59d0);
    this.installBtn.label.setX(24);
    // 폰 + 아래 화살표 그림 (이모지는 폰마다 모양이 달라서 직접 그린다)
    const ic = this.add.graphics();
    const ix = 24 - this.installBtn.label.width / 2 - 34;
    ic.fillStyle(0x1d1f33, 1);
    ic.fillRoundedRect(ix - 17, -27, 34, 50, 7);
    ic.fillStyle(0xffffff, 1);
    ic.fillRoundedRect(ix - 13, -23, 26, 42, 5);
    ic.fillStyle(0xffd23f, 1);
    ic.fillRect(ix - 3.5, -16, 7, 14);
    ic.fillTriangle(ix - 10, -4, ix + 10, -4, ix, 8);
    ic.fillStyle(0x1d1f33, 1);
    ic.fillRect(ix - 8, 12, 16, 3);
    this.installBtn.addAt(ic, 2);
    page.add([this.installGlow, this.installBtn]);
    this.refreshInstall();
    page.add(createButton(this, WIDTH - 82, iy, 132, 62, '나가기', () => this.exitApp(), 0x5a5f8a));
  }

  refreshInstall() {
    const show = !!(window.RR_INSTALL && RR_INSTALL.canShow());
    if (this.installBtn) this.installBtn.setVisible(show);
    if (this.installGlow) this.installGlow.setVisible(show);
  }

  // 앱 설치: 설치 창을 띄울 수 있으면 띄우고, 아니면 브라우저에 맞는 그림 안내 (js/install.js)
  async installApp() {
    SOUND.play(this, 'ui_click');
    const ok = await RR_INSTALL.install();
    if (!this.sys.isActive()) return;
    if (ok) this.toastBig('설치하고 있어요!\n홈 화면의 랜덤 로얄 아이콘으로 여세요');
    this.refreshInstall();
  }

  roadLabel(r) {
    if (r.at === CONFIG.HARD_FROM && r.type === 'gold') return `골드 ${r.gold} · 컴퓨터 어려움 시작`;
    if (r.type === 'gold' && r.card) return `골드 ${r.gold} · ${PROGRESS.cardName(r.card)} 열림`;
    if (r.type === 'card') return `${PROGRESS.cardName(r.key)} 열림`;
    if (r.type === 'arena') return `아레나 ${r.arena}`;
    if (r.type === 'title') return `칭호 '${r.title}'`;
    return `골드 ${r.gold}`;
  }

  // ================= 카드 =================
  buildCards(page) {
    const { WIDTH } = CONFIG;
    const all = CONFIG.CARD_UNLOCKS;
    const T = this.T;
    const cols = all.length > 12 ? 4 : 3; // 카드가 12장을 넘으면(주문 카드, RR-14) 한 줄에 4장
    const rows = Math.ceil(all.length / cols);
    const rowGap = 232 + Math.min(60, Math.max(0, this.EXT) / rows);
    page.add(this.add.text(WIDTH / 2, T + 150, `카드 모음  ${PROGRESS.cardCount()} / ${all.length}`, {
      fontFamily: CONFIG.FONT, fontSize: '42px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 8,
    }).setOrigin(0.5));
    page.add(this.add.text(WIDTH / 2, T + 196, '카드를 누르면 자세히 볼 수 있어요. 덱은 매판 새로 뽑아요!', {
      fontFamily: CONFIG.FONT, fontSize: '21px', color: '#9aa3cc',
    }).setOrigin(0.5));
    const w = cols === 4 ? 128 : 140;
    const colGap = cols === 4 ? 165 : 215;
    all.forEach((u, i) => {
      const x = WIDTH / 2 + ((i % cols) - (cols - 1) / 2) * colGap;
      const y = T + 322 + Math.floor(i / cols) * rowGap;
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
    } else if (lv) {
      // 연 카드지만 아직 유닛이 없음 ("곧 열릴 카드")
      c = soonCardView(this, x, y, u.key, w);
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

  // 카드 레벨이 적용된 체력·공격
  static levelStats(def, lv) {
    const m = 1 + CONFIG.LEVEL_STEP * ((lv || 1) - 1);
    if (def.spell) return { hp: 0, damage: Math.round(spellDamage(def, lv)) }; // 주문: 피해만
    return { hp: Math.round(def.hp * m), damage: Math.round(def.damage * m) };
  }

  openCard(u) {
    const { WIDTH } = CONFIG;
    const lv = PROGRESS.level(u.key);
    const def = UNITS[u.key];
    const box = this.track(panelBox(this, { w: 620, h: 900, title: PROGRESS.cardName(u.key) }));
    const top = box.top;
    if (def) {
      const card = createCardView(this, WIDTH / 2, top + 280, u.key, 240, true);
      if (!lv) card.setAlpha(0.55);
      box.c.add(card);
      const st = TitleScene.levelStats(def, lv || 1);
      const range = def.projectile ? `사거리 ${def.range}` : '근접';
      const tags = def.spell
        ? [def.spell.air ? '땅·하늘 모두' : '땅 유닛만', def.spell.towerPct ? `탑에는 ${Math.round(def.spell.towerPct * 100)}%만` : '탑에는 영향 없음'].join(' · ')
        : [def.flying ? '하늘을 날아요' : '', def.splash ? '범위 공격' : '', def.count ? `${def.count}마리` : '', def.targets === 'tower' ? '탑만 공격' : ''].filter(Boolean).join(' · ');
      const lines = def.spell ? [
        lv ? `레벨 ${lv} / ${CONFIG.LEVEL_MAX} · 주문 카드` : `🏆 ${u.at}에서 열려요 · 주문 카드`,
        `${cardStatsLine(def, lv || 1)}`,
        `에너지 ${def.cost} · 전장 어디든 놓을 수 있어요`,
      ] : [
        lv ? `레벨 ${lv} / ${CONFIG.LEVEL_MAX}` : `🏆 ${u.at}에서 열려요`,
        `체력 ${st.hp} · 공격 ${st.damage} · 에너지 ${def.cost}`,
        `공격 간격 ${def.attackInterval}초 · ${range}`,
      ];
      if (tags) lines.push(tags);
      box.c.add(this.add.text(WIDTH / 2, top + 530, lines.join('\n'), {
        fontFamily: CONFIG.FONT, fontSize: '26px', color: '#ffffff', align: 'center', lineSpacing: 10,
      }).setOrigin(0.5, 0));
    } else {
      const arena = CONFIG.ARENAS.slice().reverse().find((a) => u.at >= a.from);
      if (lv) {
        box.c.add(soonCardView(this, WIDTH / 2, top + 280, u.key, 240));
      } else {
        const LL = ART.placement('card_locked');
        box.c.add(ART.fitWidth(this.add.image(WIDTH / 2, top + 280, 'card_locked'), 240 * LL.width));
      }
      const msg = lv
        ? `🏆 ${u.at}을 넘어서 열었어요!\n싸울 준비 중인 새 카드예요.\n다음 업데이트부터 카드 고르기에 나와요.`
        : `아레나 ${arena.n}(${arena.name})에서 만날 새 카드예요\n🏆 ${u.at}에서 열려요`;
      box.c.add(this.add.text(WIDTH / 2, top + 530, msg, {
        fontFamily: CONFIG.FONT, fontSize: '26px', color: '#ffffff', align: 'center', lineSpacing: 10,
      }).setOrigin(0.5, 0));
    }
    // 레벨 올리기: 연 카드 · 레벨 5 미만 · 골드가 있으면
    const cost = PROGRESS.upgradeCost(u.key);
    const gold = this.P.gold;
    let note;
    let label = '레벨 올리기';
    let can = false;
    if (!lv) note = '카드를 열면 레벨을 올릴 수 있어요';
    else if (!def) note = '새 카드가 들어오면 레벨을 올릴 수 있어요';
    else if (cost === null) { note = '최고 레벨이에요!'; label = `레벨 ${CONFIG.LEVEL_MAX} (최고)`; }
    else {
      const nx = TitleScene.levelStats(def, lv + 1);
      const now = TitleScene.levelStats(def, lv);
      label = `레벨 ${lv + 1}로 올리기  🪙 ${cost}`;
      can = gold >= cost;
      const gainText = def.spell ? `피해 ${now.damage} → ${nx.damage}` : `체력 ${now.hp} → ${nx.hp} · 공격 ${now.damage} → ${nx.damage}`;
      note = can ? gainText : `골드가 ${cost - gold} 더 필요해요 (지금 🪙 ${gold})`;
    }
    const up = createButton(this, WIDTH / 2, box.bottom - 78, 460, 90, label, () => {
      const r = PROGRESS.upgrade(u.key);
      if (!r) return;
      box.close();
      this.P = PROGRESS.get();
      this.shownGold = this.P.gold;
      this.refreshChips();
      this.rebuildCards();
      this.levelUpFx(u.key, r.from, r.to);
    }, 0x2fbf71);
    up.setEnabled(can);
    box.c.add(up);
    box.c.add(this.add.text(WIDTH / 2, box.bottom - 146, note, {
      fontFamily: CONFIG.FONT, fontSize: '22px', fontStyle: 'bold', color: can ? '#7ee08a' : '#8a93b8',
    }).setOrigin(0.5));
  }

  // 카드 탭을 다시 그린다 (레벨을 올린 뒤)
  rebuildCards() {
    const page = this.pages.cards;
    page.removeAll(true);
    this.buildCards(page);
  }

  // 레벨업 연출: 카드가 가운데로 커짐 → 뒤에서 빛줄기가 돌고 → 테두리가 새 레벨 색으로 → "Lv.N" 도장 → 숫자가 굴러 올라감.
  //   화면을 누르면 닫힌다 (무작위 없이 늘 같은 모양)
  levelUpFx(key, from, to) {
    const { WIDTH } = CONFIG;
    const def = UNITS[key];
    const cy = SCREEN.TOP + SCREEN.H / 2 - 60;
    const c = this.add.container(0, 0).setDepth(7000);
    const dim = SCREEN.cover(this, 0x0b0e1a, 0.86).setInteractive();
    c.add(dim);
    const col = CONFIG.LEVEL_COLORS[to - 1];
    // 빛줄기 (돌아가는 부채꼴)
    const rays = this.add.graphics();
    rays.fillStyle(col, 0.22);
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * Math.PI * 2;
      rays.slice(0, 0, 420, a0, a0 + Math.PI / 18, false);
      rays.fillPath();
    }
    rays.setPosition(WIDTH / 2, cy);
    c.add(rays);
    this.tweens.add({ targets: rays, angle: 360, duration: 9000, repeat: -1 });
    const card = createCardView(this, WIDTH / 2, cy, key, 300, true);
    c.add(card);
    const border = this.add.graphics();
    const drawBorder = (color) => {
      border.clear();
      border.lineStyle(10, color, 1);
      border.strokeRoundedRect(WIDTH / 2 - 160, cy - card.cardH / 2 - 10, 320, card.cardH + 20, 22);
    };
    drawBorder(CONFIG.LEVEL_COLORS[from - 1]);
    c.add(border);
    card.setScale(0.3);
    border.setAlpha(0);
    this.tweens.add({ targets: card, scale: 1, duration: 360, ease: 'Back.easeOut' });
    this.tweens.add({ targets: border, alpha: 1, delay: 250, duration: 200 });
    const title = this.add.text(WIDTH / 2, cy - card.cardH / 2 - 80, '레벨 업!', {
      fontFamily: CONFIG.FONT, fontSize: '68px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 12,
    }).setOrigin(0.5).setAlpha(0);
    c.add(title);
    this.tweens.add({ targets: title, alpha: 1, y: title.y + 10, duration: 300, delay: 150, ease: 'Back.easeOut' });
    // 도장 "Lv.N"
    const stamp = this.add.text(WIDTH / 2 + 110, cy - card.cardH / 2 + 30, `Lv.${to}`, {
      fontFamily: CONFIG.FONT, fontSize: '54px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 10,
      backgroundColor: Phaser.Display.Color.IntegerToColor(col).rgba, padding: { x: 14, y: 4 },
    }).setOrigin(0.5).setAngle(-12).setScale(2.4).setAlpha(0);
    c.add(stamp);
    this.time.delayedCall(700, () => {
      if (!open) return;
      drawBorder(col);
      this.tweens.add({ targets: stamp, scale: 1, alpha: 1, duration: 220, ease: 'Quad.easeIn', onComplete: () => this.cameras.main.shake(140, 0.006) });
      SOUND.play(this, 'levelup');
      HAPTIC.buzz('merge');
      // 반짝이 (정해진 자리)
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const sp = this.add.image(WIDTH / 2, cy, 'fx_spark').setTint(i % 2 ? col : 0xffffff).setScale(1.2);
        c.add(sp);
        this.tweens.add({ targets: sp, x: WIDTH / 2 + Math.cos(a) * 230, y: cy + Math.sin(a) * 260, alpha: 0, scale: 0.2, duration: 700, ease: 'Cubic.easeOut' });
      }
    });
    // 숫자가 굴러 올라감
    const a0 = TitleScene.levelStats(def, from);
    const a1 = TitleScene.levelStats(def, to);
    const nums = this.add.text(WIDTH / 2, cy + card.cardH / 2 + 60, '', {
      fontFamily: CONFIG.FONT, fontSize: '32px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 6, align: 'center',
    }).setOrigin(0.5);
    c.add(nums);
    const roll = { k: 0 };
    const show = () => {
      const hp = Math.round(a0.hp + (a1.hp - a0.hp) * roll.k);
      const dmg = Math.round(a0.damage + (a1.damage - a0.damage) * roll.k);
      nums.setText(def.spell ? `피해 ${dmg}` : `체력 ${hp}   공격 ${dmg}`);
    };
    show();
    this.tweens.add({ targets: roll, k: 1, delay: 800, duration: 700, ease: 'Cubic.easeOut', onUpdate: show, onComplete: () => { if (nums.active) nums.setColor('#7ee08a'); } });
    const hint = this.add.text(WIDTH / 2, SCREEN.SAFE_BOTTOM - 70, '화면을 누르면 닫혀요', {
      fontFamily: CONFIG.FONT, fontSize: '22px', color: '#8a93b8',
    }).setOrigin(0.5).setAlpha(0);
    c.add(hint);
    this.tweens.add({ targets: hint, alpha: 1, delay: 1400, duration: 300 });
    let open = true;
    const close = () => { if (!open) return; open = false; this.tweens.killTweensOf([rays, roll]); c.destroy(); };
    this.time.delayedCall(600, () => { if (open) dim.on('pointerup', close); });
    this.track({ close, get open() { return open; } });
  }

  // ================= 트로피 길 =================
  buildRoad(page) {
    const { WIDTH } = CONFIG;
    const P = this.P;
    page.add(this.add.text(WIDTH / 2, this.T + 150, '트로피 길', {
      fontFamily: CONFIG.FONT, fontSize: '42px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 8,
    }).setOrigin(0.5));
    const a = PROGRESS.arena();
    page.add(this.add.text(WIDTH / 2, this.T + 196, `지금 🏆 ${P.trophies} · 아레나 ${a.n} ${a.name}`, {
      fontFamily: CONFIG.FONT, fontSize: '23px', color: '#c9cfe8',
    }).setOrigin(0.5));

    // 길 (끌어서 위아래로)
    const viewTop = this.T + 226;
    const viewBottom = this.B - 130;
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
    this.roadRowY = {}; // 칸 → 목록 안 y (받을 칸으로 굴려 보여 줄 때)
    CONFIG.ROAD.forEach((r) => {
      if (nowY === null && r.at > now) {
        nowY = y;
        rows.push(this.roadNowMarker(y, now));
        y += 56;
      }
      this.roadRowY[r.at] = y + rowH / 2 - 8;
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
    // 받기 버튼 위에서 시작해도 끌 수 있게 장면 전체의 누름을 본다 (트로피 길 탭이 보이고 창이 없을 때)
    let drag = null;
    this.roadMoved = 0;
    this.input.on('pointerdown', (p) => {
      const wy = this.cameras.main.getWorldPoint(p.x, p.y).y; // pointer.worldY 는 카메라 이동을 늦게 반영할 때가 있다
      if (this.tab !== 'road' || wy < viewTop || wy > viewBottom || this.popups.some((b) => b.open)) return;
      drag = { y: p.y, from: list.y };
      this.roadMoved = 0;
    });
    this.input.on('pointermove', (p) => {
      if (!drag || !p.isDown) return;
      this.roadMoved = Math.max(this.roadMoved, Math.abs(p.y - drag.y));
      this.setRoadY(drag.from + (p.y - drag.y));
    });
    this.input.on('pointerup', () => { drag = null; });
    this.input.on('wheel', (p, objs, dx, dy) => { if (this.tab === 'road') this.setRoadY(list.y - dy); });
  }

  setRoadY(y) {
    const { top, bottom } = this.roadView;
    const min = Math.min(top, bottom - this.roadHeight);
    this.roadList.y = Phaser.Math.Clamp(y, min, top);
  }

  // 트로피 길을 열 때: 받을 칸이 있으면 맨 앞의 받을 칸이 보이게, 없으면 "지금 여기"가 보이게
  scrollRoadToNow() {
    const first = PROGRESS.claimable()[0];
    const y = first ? this.roadRowY[first.at] - 80 : this.roadNowY - 160;
    this.setRoadY(this.roadView.top - y);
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
    const reached = this.P.best >= r.at; // 최고 트로피로 넘은 칸 (트로피가 조금 내려가도 받을 수 있다)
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
    } else if (r.type === 'gold' && r.card && UNITS[r.card]) {
      icon = this.add.image(220, 0, UNITS[r.card].art);
      icon.setScale(Math.min(64 / icon.width, 64 / icon.height));
    } else {
      icon = r.type === 'gold' ? ART.fitHeight(this.add.image(220, 0, 'icon_gold'), 52)
        : this.add.text(220, 0, { card: '🃏', arena: '🏟️', title: '👑' }[r.type], { fontSize: '40px', padding: { x: 8, y: 6 } }).setOrigin(0.5);
    }
    let title = this.roadLabel(r);
    let sub = '';
    if (r.type === 'arena') { title = `아레나 ${r.arena} · ${CONFIG.ARENAS[r.arena - 1].name}`; sub = `${PROGRESS.cardName(r.key)} 열림`; }
    if (r.type === 'title') sub = `🪙 ${r.gold}`;
    if (r.type === 'gold' && r.card) { title = `${PROGRESS.cardName(r.card)} 열림`; sub = `주문 카드 · 🪙 ${r.gold}`; }
    const t = this.add.text(270, sub ? -14 : 0, title, {
      fontFamily: CONFIG.FONT, fontSize: '27px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 4,
    }).setOrigin(0, 0.5);
    c.add([icon, t]);
    if (sub) c.add(this.add.text(270, 20, sub, { fontFamily: CONFIG.FONT, fontSize: '21px', color: '#c9cfe8' }).setOrigin(0, 0.5));
    const stateText = (txt, col) => this.add.text(WIDTH - 60, 0, txt, {
      fontFamily: CONFIG.FONT, fontSize: '22px', fontStyle: 'bold', color: col,
    }).setOrigin(1, 0.5);
    if (got) c.add(stateText('받음 ✓', '#7ee2a8'));
    else if (reached) {
      // 받기 버튼 (끌어서 움직이던 손가락이나, 가려진 곳에서 눌린 것은 무시)
      const btn = createButton(this, WIDTH - 118, 0, 130, 62, '받기', () => {
        const py = this.input.activePointer.y;
        if (this.roadMoved > 14 || py < this.roadView.top || py > this.roadView.bottom) return;
        this.claimRoad(r, c, btn, stateText);
      }, 0x2fbf71);
      c.add(btn);
      this.tweens.add({ targets: btn, scale: 1.07, duration: 480, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    } else c.add(stateText('🔒', '#8a93b8'));
    if (!reached) c.setAlpha(0.8);
    return c;
  }

  // 트로피 길 칸 받기: 골드가 들어오고 "받음 ✓", 동전이 위 띠로
  claimRoad(r, row, btn, stateText) {
    const got = PROGRESS.claimRoad(r.at);
    if (!got) return;
    const x = btn.x;
    const y = this.roadList.y + row.y;
    btn.destroy();
    const done = stateText('받음 ✓', '#7ee2a8');
    row.add(done);
    done.setScale(1.5);
    this.tweens.add({ targets: done, scale: 1, duration: 260, ease: 'Back.easeOut' });
    HAPTIC.buzz('merge');
    SOUND.play(this, 'coin');
    this.refreshDot();
    this.refreshHomeNote();
    this.flyCoins(x, y, got.gold || 0);
    if (got.type === 'title') {
      this.refreshName();
      this.time.delayedCall(500, () => this.toastBig(`👑 칭호 '${got.title}'을 받았어요!`));
    }
  }

  // ================= 설정 =================
  openSettings() {
    const { WIDTH } = CONFIG;
    const box = this.track(panelBox(this, { w: 640, h: 1180, title: '설정' }));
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
    // 친구 대결에서 친구가 보낸 감정 표현 보기 (RR-12)
    const emoOn = () => !SETTINGS.get('hideEmotes', false);
    row('친구 감정 표현', emoOn() ? '보기' : '숨김', (b) => {
      SETTINGS.set('hideEmotes', emoOn());
      b.label.setText(emoOn() ? '보기' : '숨김');
      b.setColor(emoOn() ? 0x2fbf71 : 0x5a5f72);
    }, emoOn() ? 0x2fbf71 : 0x5a5f72);
    row('사용법', '보기', () => { box.close(); this.openHowTo(); }, 0x4c7cf0);
    row('길잡이', '다시 보기', () => { box.close(); TUTORIAL.start(this); }, 0x4c7cf0); // 첫 판 길잡이 다시 (RR-15)
    // 앱으로 설치 (로비의 큰 버튼과 같다)
    const I = window.RR_INSTALL;
    if (I && I.canShow()) row('앱으로 설치', '설치', () => { box.close(); this.installApp(); }, 0x9b59d0);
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
    // 지금 버전 (배포할 때마다 바뀐다: 새 버전으로 바뀌었는지 볼 때)
    const ver = this.add.text(WIDTH / 2, box.bottom - 136, '', {
      fontFamily: CONFIG.FONT, fontSize: '19px', color: '#6f789f',
    }).setOrigin(0.5);
    box.c.add(ver);
    const where = window.RR_INSTALL && RR_INSTALL.standalone ? '앱' : '브라우저';
    PWA.getVersion().then((v) => { if (ver.active) ver.setText(`버전 ${v || '-'} · ${where}`); });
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

  // 홈의 알림 줄 다시 쓰기 (받은 골드 등은 위 띠에서 보이므로 여기서는 전적 줄만 그대로)
  refreshHomeNote() {
    if (!this.homeNote) return;
    const P = this.P;
    const lines = this.homeNote.text.split('\n');
    lines[lines.length - 1] = `연 카드 ${PROGRESS.cardCount()} / ${CONFIG.CARD_UNLOCKS.length}장 · 혼자 하기 ${P.solo.w}승 ${P.solo.l}패 · 최고 🏆 ${P.best}`;
    this.homeNote.setText(lines.join('\n'));
  }

  // ================= 로비에 들어올 때 (arrival) =================
  // 차례: 바로 받은 골드 동전 → 승리 상자들 → 새 아레나 → 새 카드. 뒤로 가기를 누르면 남은 것을 건너뛴다
  //   (상자는 저장에 남아 다음에 로비에 올 때 다시 나온다. 카드·아레나는 이미 열려 있다)
  arrive(gain, news) {
    const steps = [];
    if (gain > 0) steps.push((done) => this.flyCoins(CONFIG.WIDTH / 2, 700, gain, done));
    for (let i = 0; i < this.P.chests.length; i++) steps.push((done) => this.showChest(done));
    news.filter((n) => n.startsWith('arena:')).forEach((n) => steps.push((done) => this.showNewArena(+n.slice(6), done)));
    news.filter((n) => n.startsWith('card:')).forEach((n) => steps.push((done) => this.showNewCard(n.slice(5), done)));
    this.arrivalStop = false;
    const next = () => {
      if (this.arrivalStop || !steps.length || !this.sys.isActive()) { this.goldChip.setDepth(101); return; }
      steps.shift()(next);
    };
    next();
  }

  // 전면 화면 하나 (어두운 바탕 + 내용 컨테이너). 뒤로 가기로 닫으면 남은 arrival 을 멈춘다
  overlay(alpha = 0.9) {
    const { WIDTH, HEIGHT } = CONFIG;
    const c = this.add.container(0, 0).setDepth(6400);
    const dim = this.add.rectangle(0, SCREEN.TOP, WIDTH, SCREEN.H, 0x0b0e1a, alpha).setOrigin(0).setInteractive();
    c.add(dim);
    c.dim = dim;
    let closed = false;
    const box = {
      c,
      close: () => { if (closed) return; closed = true; this.arrivalStop = true; this.goldChip.setDepth(101); c.destroy(); },
      finish: () => { if (closed) return; closed = true; c.destroy(); },
      get open() { return !closed; },
    };
    this.track(box);
    this.goldChip.setDepth(6450); // 동전이 날아갈 골드 칩은 어두운 바탕 위로
    return box;
  }

  // "눌러서 계속" (ms 뒤부터 바탕을 누르면 다음으로)
  tapToContinue(box, ms, done, y = 1110) {
    const hint = this.add.text(CONFIG.WIDTH / 2, y, '화면을 누르면 계속', {
      fontFamily: CONFIG.FONT, fontSize: '26px', color: '#c9cfe8',
    }).setOrigin(0.5).setAlpha(0);
    box.c.add(hint);
    this.time.delayedCall(ms, () => {
      if (!box.open) return;
      this.tweens.add({ targets: hint, alpha: 1, duration: 300 });
      this.tweens.add({ targets: hint, alpha: 0.45, delay: 300, duration: 700, yoyo: true, repeat: -1 });
      box.c.dim.once('pointerup', () => { box.finish(); done(); });
    });
  }

  // 빛줄기 (돌아가는 부채꼴 여러 개) — 상자·새 카드 뒤
  rays(box, x, y, color = 0xffe066, r = 420) {
    const g = this.add.graphics({ x, y });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillStyle(color, 0.16);
      g.slice(0, 0, r, a, a + 0.16, false);
      g.fillPath();
    }
    box.c.add(g);
    this.tweens.add({ targets: g, angle: 360, duration: 14000, repeat: -1 });
    g.setScale(0);
    this.tweens.add({ targets: g, scale: 1, duration: 420, ease: 'Back.easeOut' });
    return g;
  }

  // 반짝이 터짐 (방향은 황금각으로 고르게: 연출에 Math.random 을 쓰지 않는다)
  burst(box, x, y, n = 18, color = 0xffe066, dist = 220) {
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996;
      const d = dist * (0.6 + ((i * 7) % 5) / 10);
      const p = this.add.image(x, y, 'fx_spark').setTint(color).setScale(1.2);
      box.c.add(p);
      this.tweens.add({
        targets: p, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, alpha: 0, scale: 0.3,
        duration: 650 + (i % 4) * 90, ease: 'Cubic.easeOut', onComplete: () => p.destroy(),
      });
    }
  }

  // 동전이 (x, y) 에서 위 띠 골드 칩으로 날아가고, 닿을 때마다 골드 숫자가 올라간다
  flyCoins(x, y, amount, done) {
    const target = this.shownGold + amount;
    if (amount <= 0) { if (done) done(); return; }
    const n = Phaser.Math.Clamp(Math.round(amount / 12), 4, 14);
    const chip = this.goldChip;
    let landed = 0;
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996;
      const r = 26 + (i % 3) * 16;
      const coin = this.add.container(x, y).setDepth(6500);
      coin.add(ART.fitHeight(this.add.image(0, 0, 'icon_gold'), 34));
      coin.setScale(0.2);
      this.tweens.add({ targets: coin, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, scale: 1, duration: 220, ease: 'Back.easeOut' });
      this.tweens.add({
        targets: coin, x: chip.x - 48, y: chip.y, scale: 0.7, delay: 260 + i * 55, duration: 480, ease: 'Cubic.easeIn',
        onComplete: () => {
          coin.destroy();
          landed++;
          SOUND.play(this, 'coin', 0.7);
          this.shownGold = landed >= n ? target : Math.min(target, this.shownGold + Math.ceil(amount / n));
          this.refreshChips();
          this.tweens.killTweensOf(chip);
          chip.setScale(1.14);
          this.tweens.add({ targets: chip, scale: 1, duration: 160, ease: 'Quad.easeOut' });
          if (landed % 2 === 1) SOUND.play(this, 'card_pick');
          if (landed >= n && done) this.time.delayedCall(220, done);
        },
      });
    }
  }

  // 승리 상자: 나타남 → 누르면 흔들림 → 뚜껑 열림 → 빛 → 골드 숫자 → 동전이 골드 칩으로
  showChest(done) {
    const { WIDTH } = CONFIG;
    const box = this.overlay();
    const left = this.P.chests.length;
    const title = this.add.text(WIDTH / 2, 300, left > 1 ? `승리 상자! (${left}개)` : '승리 상자!', {
      fontFamily: CONFIG.FONT, fontSize: '64px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 10,
    }).setOrigin(0.5);
    box.c.add(title);
    const cy = 640;
    const glow = this.add.image(WIDTH / 2, cy, 'fx_glow').setTint(0xffd23f).setScale(0).setAlpha(0.7);
    box.c.add(glow);
    const P = ART.placement('chest_closed');
    const chest = ART.fitWidth(this.add.image(WIDTH / 2, cy + (P.y || 0), 'chest_closed'), P.width);
    const s0 = chest.scale;
    box.c.add(chest);
    chest.setScale(0);
    this.tweens.add({ targets: chest, scale: s0, duration: 420, ease: 'Back.easeOut' });
    this.tweens.add({ targets: chest, y: chest.y - 12, delay: 420, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const hint = this.add.text(WIDTH / 2, 880, '👆 눌러서 열기', {
      fontFamily: CONFIG.FONT, fontSize: '36px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 7,
    }).setOrigin(0.5);
    box.c.add(hint);
    this.tweens.add({ targets: hint, scale: 1.08, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    let opened = false;
    const open = () => {
      if (opened || !box.open) return;
      opened = true;
      const got = PROGRESS.openChest(); // 골드를 넣고 상자를 지우는 것을 한 번에 저장
      hint.destroy();
      this.tweens.killTweensOf(chest);
      chest.y = cy + (P.y || 0);
      // 흔들림
      this.tweens.add({
        targets: chest, angle: { from: -9, to: 9 }, duration: 70, yoyo: true, repeat: 3,
        onComplete: () => {
          chest.angle = 0;
          const PO = ART.placement('chest_open');
          chest.setTexture('chest_open');
          ART.fitWidth(chest, PO.width);
          const s1 = chest.scale;
          chest.y = cy + (PO.y || 0);
          chest.setScale(s1 * 1.25);
          this.tweens.add({ targets: chest, scale: s1, duration: 320, ease: 'Back.easeOut' });
          this.rays(box, WIDTH / 2, cy - 30);
          box.c.bringToTop(chest);
          this.tweens.add({ targets: glow, scale: 7, alpha: 0.35, duration: 380, ease: 'Cubic.easeOut' });
          this.burst(box, WIDTH / 2, cy - 40);
          SOUND.play(this, 'merge_max');
          HAPTIC.buzz('win');
          if (!got) { this.tapToContinue(box, 600, done); return; }
          const g1 = this.add.text(WIDTH / 2, cy - 190, `🪙 ${got.gold}`, {
            fontFamily: CONFIG.FONT, fontSize: '72px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 10,
          }).setOrigin(0.5).setScale(0);
          box.c.add(g1);
          this.tweens.add({ targets: g1, scale: 1, duration: 360, ease: 'Back.easeOut' });
          let total = got.gold;
          if (got.bonus) {
            const g2 = this.add.text(WIDTH / 2, cy + 190, `오늘 첫 승 보너스 🪙 +${got.bonus}`, {
              fontFamily: CONFIG.FONT, fontSize: '36px', fontStyle: 'bold', color: '#7ee2a8', stroke: '#1d1f33', strokeThickness: 7,
            }).setOrigin(0.5).setScale(0);
            box.c.add(g2);
            this.tweens.add({ targets: g2, scale: 1, delay: 420, duration: 360, ease: 'Back.easeOut', onStart: () => SOUND.play(this, 'coin') });
            total += got.bonus;
          }
          this.time.delayedCall(got.bonus ? 1000 : 650, () => {
            if (!box.open) return;
            this.flyCoins(WIDTH / 2, cy - 190, total, () => this.tapToContinue(box, 100, done, 1000));
          });
        },
      });
    };
    box.c.dim.on('pointerup', open);
  }

  // 새 아레나!: 배경이 동그랗게 열리고 이름이 찍힌다
  showNewArena(n, done) {
    const { WIDTH, HEIGHT } = CONFIG;
    const a = CONFIG.ARENAS[n - 1];
    if (!a) { done(); return; }
    const box = this.overlay(0.96);
    const bg = this.add.image(WIDTH / 2, HEIGHT / 2 - 60, ART.arenaBg(this, n));
    bg.setScale(Math.max(WIDTH / bg.width, 900 / bg.height));
    box.c.add(bg);
    const shape = this.make.graphics({ add: false });
    shape.fillStyle(0xffffff);
    shape.fillCircle(0, 0, 100);
    shape.setPosition(WIDTH / 2, HEIGHT / 2 - 60);
    shape.setScale(0.01);
    bg.setMask(shape.createGeometryMask());
    this.tweens.add({ targets: shape, scale: 9, duration: 900, ease: 'Cubic.easeInOut' });
    const shade = this.add.rectangle(0, SCREEN.TOP, WIDTH, SCREEN.H, 0x0b0e1a, 0.35).setOrigin(0);
    box.c.add(shade);
    SOUND.play(this, 'deck_reveal');
    const big = this.add.text(WIDTH / 2, 330, '새 아레나!', {
      fontFamily: CONFIG.FONT, fontSize: '100px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 14,
    }).setOrigin(0.5).setScale(3).setAlpha(0);
    box.c.add(big);
    this.tweens.add({
      targets: big, scale: 1, alpha: 1, delay: 700, duration: 320, ease: 'Back.easeOut',
      onStart: () => { SOUND.play(this, 'new_arena'); HAPTIC.buzz('win'); },
      onComplete: () => this.cameras.main.shake(180, 0.006),
    });
    const rib = this.add.container(WIDTH / 2, 470).setAlpha(0);
    const rg = this.add.graphics();
    rg.fillStyle(0x3b82f6, 1);
    rg.fillRoundedRect(-260, -38, 520, 76, 38);
    rg.lineStyle(5, 0x1d1f33, 1);
    rg.strokeRoundedRect(-260, -38, 520, 76, 38);
    rib.add([rg, this.add.text(0, -2, `아레나 ${a.n} · ${a.name}`, {
      fontFamily: CONFIG.FONT, fontSize: '42px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 7,
    }).setOrigin(0.5)]);
    box.c.add(rib);
    this.tweens.add({ targets: rib, alpha: 1, y: { from: 520, to: 470 }, delay: 1050, duration: 300, ease: 'Back.easeOut' });
    // 이 아레나에서 바뀌는 것
    const lvKey = CONFIG.ARENA_AI[n];
    const prevKey = CONFIG.ARENA_AI[n - 1];
    const lines = [];
    if (lvKey && lvKey !== prevKey) lines.push(`컴퓨터가 더 똑똑해져요 (${CONFIG.AI.LEVELS[lvKey].label})`);
    const cards = CONFIG.CARD_UNLOCKS.filter((u) => u.at >= a.from && (!CONFIG.ARENAS[n] || u.at < CONFIG.ARENAS[n].from));
    if (cards.length) lines.push(`이 아레나에서 열리는 카드: ${cards.map((u) => PROGRESS.cardName(u.key)).join(' · ')}`);
    if (!CONFIG.ARENAS[n] && CONFIG.AI.LEVELS.hard) lines.push(`트로피 ${CONFIG.HARD_FROM}부터는 컴퓨터가 어려움이에요`);
    lines.push(`트로피가 ${a.from} 아래로는 내려가지 않아요`);
    const info = this.add.text(WIDTH / 2, 930, lines.join('\n'), {
      fontFamily: CONFIG.FONT, fontSize: '27px', fontStyle: 'bold', color: '#ffffff', align: 'center', lineSpacing: 10,
      stroke: '#1d1f33', strokeThickness: 6,
    }).setOrigin(0.5).setAlpha(0);
    if (info.width > 660) info.setScale(660 / info.width);
    box.c.add(info);
    this.tweens.add({ targets: info, alpha: 1, delay: 1350, duration: 300 });
    this.tapToContinue(box, 1600, () => { shape.destroy(); done(); });
  }

  // 새 카드!: 카드 뒷면이 뒤집히며 앞면이 나오고 빛이 난다
  showNewCard(key, done) {
    const { WIDTH } = CONFIG;
    const box = this.overlay();
    const cy = 640;
    const w = 280;
    const big = this.add.text(WIDTH / 2, 250, '새 카드!', {
      fontFamily: CONFIG.FONT, fontSize: '92px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 13,
    }).setOrigin(0.5).setScale(0);
    box.c.add(big);
    this.tweens.add({ targets: big, scale: 1, duration: 320, ease: 'Back.easeOut' });
    // 뒷면
    const back = this.add.container(WIDTH / 2, cy);
    const h = w * 1.37;
    const bg = this.add.graphics();
    bg.fillStyle(0x1d1f33, 1);
    bg.fillRoundedRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12, 26);
    bg.fillStyle(0x3b4fb8, 1);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 22);
    bg.lineStyle(6, 0xffd23f, 1);
    bg.strokeRoundedRect(-w / 2 + 14, -h / 2 + 14, w - 28, h - 28, 16);
    back.add([bg, this.add.text(0, 0, '?', {
      fontFamily: CONFIG.FONT, fontSize: '160px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 12,
    }).setOrigin(0.5)]);
    box.c.add(back);
    back.setScale(0);
    this.tweens.add({ targets: back, scale: 1, duration: 360, ease: 'Back.easeOut' });
    this.tweens.add({ targets: back, angle: { from: -3, to: 3 }, delay: 360, duration: 90, yoyo: true, repeat: 3 });
    const soon = !UNITS[key];
    // 뒤집기: 가로로 접혔다가 앞면으로 펴짐
    this.time.delayedCall(900, () => {
      if (!box.open) return;
      this.tweens.add({
        targets: back, scaleX: 0, duration: 160, ease: 'Quad.easeIn',
        onComplete: () => {
          back.destroy();
          this.rays(box, WIDTH / 2, cy, soon ? 0x9fb4ff : 0xffe066);
          const glow = this.add.image(WIDTH / 2, cy, 'fx_glow').setTint(0xffffff).setScale(1).setAlpha(0.9);
          box.c.add(glow);
          this.tweens.add({ targets: glow, scale: 9, alpha: 0, duration: 520, ease: 'Cubic.easeOut', onComplete: () => glow.destroy() });
          const front = soon ? soonCardView(this, WIDTH / 2, cy, key, w) : createCardView(this, WIDTH / 2, cy, key, w, true);
          box.c.add(front);
          front.scaleX = 0;
          this.tweens.add({ targets: front, scaleX: 1, duration: 200, ease: 'Back.easeOut' });
          this.burst(box, WIDTH / 2, cy, 22, soon ? 0x9fb4ff : 0xffe066, 280);
          SOUND.play(this, 'new_card');
          HAPTIC.buzz('merge');
          const name = this.add.text(WIDTH / 2, cy + h / 2 + 70, PROGRESS.cardName(key), {
            fontFamily: CONFIG.FONT, fontSize: '50px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 9,
          }).setOrigin(0.5).setAlpha(0);
          const sub = this.add.text(WIDTH / 2, cy + h / 2 + 135, soon ? '곧 열릴 카드예요! 다음 업데이트부터 카드 고르기에 나와요' : '이제 카드 고르기에 나와요!', {
            fontFamily: CONFIG.FONT, fontSize: '27px', fontStyle: 'bold', color: soon ? '#9fb4ff' : '#7ee2a8', stroke: '#1d1f33', strokeThickness: 5,
          }).setOrigin(0.5).setAlpha(0);
          if (sub.width > 660) sub.setScale(660 / sub.width);
          box.c.add([name, sub]);
          this.tweens.add({ targets: [name, sub], alpha: 1, delay: 200, duration: 260 });
          this.tapToContinue(box, 700, done, 1150);
        },
      });
    });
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

  // 첫 판 길잡이 권하기 (처음 연 사람에게 한 번). "나중에"를 눌러도 첫 "전투"는 길잡이 판으로 시작한다
  offerTutorial() {
    if (this.popups.some((b) => b.open)) return;
    SETTINGS.set('tutOffered', true);
    this.track(confirmBox(this, {
      title: '처음 왔어요?',
      sub: '1분짜리 길잡이 판에서\n카드 놓기부터 승리까지 배워 봐요!',
      okLabel: '길잡이 시작', cancelLabel: '나중에', okColor: 0x2fbf71,
      onOk: () => TUTORIAL.start(this),
    }));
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
    const guide = document.getElementById('rr-guide'); // 설치 그림 안내
    if (guide) { guide.remove(); BACKNAV.arm(); return; }
    this.popups = this.popups.filter((b) => b.open);
    if (this.backBox && this.backBox.open) { this.backBox.close(); BACKNAV.arm(); return; }
    const top = this.popups.pop();
    if (top) { top.close(); BACKNAV.arm(); return; }
    if (this.tab !== 'home') { this.setTab('home'); BACKNAV.arm(); return; }
    quickToast(this, '한 번 더 누르면 종료됩니다', 1030);
    this.time.delayedCall(2000, () => BACKNAV.arm()); // 2초가 지나면 다시 받기
  }

  // 나가기 버튼: 앱 닫기를 한 번 시도하고, 안 되면 나가는 방법 안내.
  // 안내가 뜰 때 쌓아 둔 뒤로 가기 기록을 빼 두므로, 그다음 뒤로 가기 한 번이면 바로 나가진다.
  exitApp() {
    BACKNAV.tryClose(() => {
      const app = !!(window.RR_INSTALL && RR_INSTALL.standalone); // 설치한 앱 안
      let title = '앱을 직접 닫을 수 없어요';
      let sub = '브라우저 탭이나 창을 닫아 주세요.';
      if (BACKNAV.isIOS) {
        title = app ? '이렇게 나가요' : title;
        sub = '화면 아래에서 위로 밀어\n홈 화면으로 나가세요.';
      } else if (BACKNAV.isAndroid) {
        title = app ? '이렇게 나가요' : title;
        sub = app
          ? '뒤로 가기를 한 번 더 누르면 닫혀요.\n홈 버튼을 눌러도 돼요.'
          : '뒤로 가기를 한 번 누르거나\n홈 버튼으로 나가세요.';
      }
      this.backBox = confirmBox(this, { title, sub, okLabel: '알겠어요', cancelLabel: null, okColor: 0x4c7cf0 });
    });
  }

  // "전투": 지금 아레나 기준 난이도 (CONFIG.ARENA_AI), 트로피·골드가 바뀌는 판
  startBattle() {
    this.scene.stop('HowTo');
    if (!PROGRESS.tutorialDone()) { TUTORIAL.start(this); return; } // 처음 하는 사람의 첫 전투는 길잡이 판 (RR-15)
    goScene(this, 'Draft', { levelKey: PROGRESS.aiDifficulty(), practice: false, ranked: true });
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
