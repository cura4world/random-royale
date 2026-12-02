// 사용법: 넘겨 보는 5장. 로비 위에 겹쳐 띄운다. 처음 열 때 한 번 자동으로 나온다.
class HowToScene extends Phaser.Scene {
  constructor() {
    super('HowTo');
  }

  create() {
    SCREEN.fit(this); // 폰 비율만큼 늘어난 화면에서 기준 화면(720x1280)을 가운데로 (js/screen.js)
    const { WIDTH, HEIGHT } = CONFIG;
    this.add.rectangle(0, SCREEN.TOP, WIDTH, SCREEN.H, 0x000000, 0.72).setOrigin(0).setInteractive(); // 뒤 화면 터치 막기

    const g = this.add.graphics();
    drawPanel(g, 40, 130, WIDTH - 80, 1020, { fill: 0x262c52 });

    this.pageTitle = this.add.text(WIDTH / 2, 210, '', {
      fontFamily: CONFIG.FONT, fontSize: '52px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 8,
    }).setOrigin(0.5);
    this.pageBody = this.add.text(WIDTH / 2, 795, '', {
      fontFamily: CONFIG.FONT, fontSize: '29px', color: '#ffffff', align: 'center', lineSpacing: 10, wordWrap: { width: 580 },
    }).setOrigin(0.5, 0);
    this.stage = this.add.container(0, 0); // 페이지마다 바뀌는 그림
    this.PAGES = [this.page1, this.page2, this.page3, this.page4, this.pageSpell, this.page5];
    const n = this.PAGES.length;

    this.dots = this.PAGES.map((_, i) => this.add.circle(WIDTH / 2 + (i - (n - 1) / 2) * 34, 1022, 9, 0x4a5285));
    this.prevBtn = createButton(this, 190, 1085, 220, 84, '이전', () => this.show(this.page - 1), 0x4c7cf0);
    this.nextBtn = createButton(this, WIDTH - 190, 1085, 220, 84, '다음', () => this.next());
    const close = this.add.text(WIDTH - 70, 160, '✕', {
      fontFamily: CONFIG.FONT, fontSize: '44px', fontStyle: 'bold', color: '#c9cfe8',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    close.on('pointerup', () => this.close());

    this.page = 0;
    this.show(0);
  }

  next() {
    if (this.page >= this.PAGES.length - 1) this.close();
    else this.show(this.page + 1);
  }

  onBack() {
    this.close();
  }

  close() {
    SETTINGS.set('seenHowTo', true);
    this.scene.stop();
  }

  show(p) {
    if (p < 0 || p >= this.PAGES.length) return;
    this.page = p;
    this.tweens.killAll();
    this.time.removeAllEvents(); // 앞 페이지의 반복 연출 멈추기
    this.stage.removeAll(true);
    this.dots.forEach((d, i) => d.setFillStyle(i === p ? 0xffd23f : 0x4a5285));
    this.prevBtn.setVisible(p > 0);
    this.nextBtn.label.setText(p === this.PAGES.length - 1 ? '시작하기!' : '다음');
    this.PAGES[p].call(this);
  }

  // ---- 1. 카드 고르기 ----
  page1() {
    this.pageTitle.setText('① 카드 8장 고르기');
    this.pageBody.setText('라운드마다 4장 중 2장을 골라\n덱 8장을 만들어요. 전투에서는 4장을 들고\n낸 카드 자리에 "다음" 카드가 들어와요.');
    const keys = ['archer', 'griffon', 'giant'];
    keys.forEach((k, i) => {
      const c = createCardView(this, 190 + i * 170, 450, k, 150);
      this.stage.add(c);
      if (i === 1) {
        const glow = this.add.graphics();
        glow.lineStyle(8, 0xffd23f, 1);
        glow.strokeRoundedRect(-c.cardW / 2 - 6, -c.cardH / 2 - 6, c.cardW + 12, c.cardH + 12, 18);
        c.addAt(glow, 0);
        this.tweens.add({ targets: c, scale: 1.08, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
    });
    const arrow = this.add.text(CONFIG.WIDTH / 2, 650, '▼', { fontFamily: CONFIG.FONT, fontSize: '54px', color: '#ffd23f' }).setOrigin(0.5);
    this.stage.add(arrow);
    this.tweens.add({ targets: arrow, y: 675, duration: 500, yoyo: true, repeat: -1 });
    for (let i = 0; i < 4; i++) {
      const x = 180 + i * 120;
      const slot = this.add.rectangle(x, 750, 90, 60, 0x1b2040).setStrokeStyle(3, 0x3b4270);
      this.stage.add(slot);
      if (i === 0) {
        const img = this.add.image(x, 750, UNITS.griffon.art);
        img.setScale(Math.min(50 / img.width, 50 / img.height));
        this.stage.add(img);
      }
    }
  }

  // ---- 2. 끌어서 놓기 ----
  page2() {
    this.pageTitle.setText('② 끌어서 놓기');
    this.pageBody.setText('카드를 끌어서 내 진영(강 아래)에\n놓으면 유닛이 나와요.\n에너지는 1초에 1씩 차요 (최대 10).');
    const W = CONFIG.WIDTH;
    const field = this.add.graphics();
    field.fillStyle(0x6cbf4a, 1);
    field.fillRoundedRect(110, 290, W - 220, 420, 20);
    field.fillStyle(0x3b8fd6, 1);
    field.fillRect(110, 380, W - 220, 26);
    field.fillStyle(0xffffff, 0.16);
    field.fillRoundedRect(122, 420, W - 244, 200, 14);
    field.lineStyle(4, 0xffffff, 0.6);
    field.strokeRoundedRect(122, 420, W - 244, 200, 14);
    this.stage.add(field);
    const card = createCardView(this, W / 2, 700, 'swordsman', 110);
    this.stage.add(card);
    const unit = this.add.image(W / 2, 520, UNITS.swordsman.art).setAlpha(0);
    unit.setScale(70 / unit.width);
    const hand = this.add.text(W / 2 + 20, 730, '👆', { fontSize: '64px', padding: { x: 8, y: 6 } }).setOrigin(0.3, 0);
    this.stage.add([unit, hand]);
    const loop = () => {
      hand.setPosition(W / 2 + 20, 730).setAlpha(1);
      unit.setAlpha(0).setScale(0.2 * (70 / unit.width) * 5);
      this.tweens.add({
        targets: hand, y: 540, duration: 900, delay: 400, ease: 'Cubic.easeInOut',
        onComplete: () => {
          unit.setAlpha(1).setScale(70 / unit.width * 0.3);
          this.tweens.add({ targets: unit, scale: 70 / unit.width, duration: 260, ease: 'Back.easeOut' });
          this.tweens.add({ targets: hand, alpha: 0, duration: 300, delay: 300, onComplete: () => this.time.delayedCall(600, loop) });
        },
      });
    };
    loop();
  }

  // ---- 3. 합체 ----
  page3() {
    this.pageTitle.setText('③ 합체');
    this.pageBody.setText('같은 종류·같은 단계의 내 유닛 둘이\n닿으면 합체해서 더 크고 세져요.\n최대 ★★★ (정찰대는 합체 안 함)');
    const W = CONFIG.WIDTH;
    const a = this.add.image(W / 2 - 150, 520, UNITS.swordsman.art);
    const b = this.add.image(W / 2 + 150, 520, UNITS.swordsman.art);
    const s0 = 90 / a.width;
    a.setScale(s0);
    b.setScale(s0);
    const big = this.add.image(W / 2, 510, UNITS.swordsman.art).setAlpha(0);
    const stars = this.add.text(W / 2, 360, '★★', {
      fontFamily: CONFIG.FONT, fontSize: '48px', fontStyle: 'bold', color: '#ffe066', stroke: '#1d1f33', strokeThickness: 6,
    }).setOrigin(0.5).setAlpha(0);
    this.stage.add([a, b, big, stars]);
    const loop = () => {
      a.setPosition(W / 2 - 150, 520).setAlpha(1);
      b.setPosition(W / 2 + 150, 520).setAlpha(1);
      big.setAlpha(0);
      stars.setAlpha(0);
      this.tweens.add({ targets: a, x: W / 2 - 20, duration: 800, delay: 300 });
      this.tweens.add({
        targets: b, x: W / 2 + 20, duration: 800, delay: 300,
        onComplete: () => {
          a.setAlpha(0);
          b.setAlpha(0);
          big.setAlpha(1).setScale(s0);
          stars.setAlpha(1);
          this.tweens.add({ targets: big, scale: s0 * 1.5, duration: 320, ease: 'Back.easeOut' });
          this.time.delayedCall(1600, loop);
        },
      });
    };
    loop();
  }

  // ---- 4. 이기는 법 ----
  page4() {
    this.pageTitle.setText('④ 이기는 법');
    this.pageBody.setText('가운데 본진 탑을 부수면 바로 승리!\n2분이 끝나면 탑을 많이 깬 쪽이 이기고\n같으면 연장전 1분 (먼저 탑을 깨면 승리).\n남은 30초는 에너지 2배 · 강은 다리로만 건너요.');
    const W = CONFIG.WIDTH;
    const tower = this.add.image(W / 2 - 110, 560, 'tower_main_enemy');
    tower.setScale(230 / tower.height);
    const griffon = this.add.image(W / 2 + 130, 470, UNITS.griffon.art);
    griffon.setScale(110 / griffon.width);
    const archer = this.add.image(W / 2 + 150, 650, UNITS.archer.art);
    archer.setScale(80 / archer.width);
    this.stage.add([tower, griffon, archer]);
    this.tweens.add({ targets: griffon, y: 450, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  // ---- 5. 주문 카드 (RR-14) ----
  pageSpell() {
    this.pageTitle.setText('⑤ 주문 카드');
    this.pageBody.setText(`보라색 '주문' 카드는 유닛을 부르지 않고
전장 어디든(상대 진영도) 놓을 수 있어요.
끄는 동안 보이는 원 안에 효과가 나요.
탑에는 피해가 조금만 들어가요.`);
    const W = CONFIG.WIDTH;
    // 주문 카드 3장
    ['arrows', 'meteor', 'whirl'].forEach((key, i) => {
      const card = createCardView(this, W / 2 + (i - 1) * 190, 395, key, 150);
      this.stage.add(card);
    });
    // 범위 원 + 그 안의 적 3마리, 회오리가 돌며 가운데로 모은다 (반복)
    const cx = W / 2;
    const cy = 650;
    const circle = this.add.circle(cx, cy, 105, 0x3b82f6, 0.12).setStrokeStyle(4, 0xffffff, 0.8);
    const swirl = this.add.image(cx, cy, 'spell_whirl_fx').setAlpha(0);
    const full = 220 / swirl.width;
    swirl.setScale(full * 0.3);
    const foes = [[-70, -30], [60, -45], [20, 55]].map(([dx, dy]) => {
      const u = this.add.image(cx + dx, cy + dy, UNITS.swordsman.art);
      u.setScale(70 / u.height).setTint(0xffb0b0);
      u.home = [cx + dx, cy + dy];
      return u;
    });
    this.stage.add([circle, swirl, ...foes]);
    const loop = () => {
      foes.forEach((u) => { u.setPosition(u.home[0], u.home[1]); u.setAngle(0); });
      swirl.setAlpha(0).setScale(full * 0.3).setAngle(0);
      this.tweens.add({ targets: swirl, alpha: 0.9, scale: full, duration: 260, ease: 'Back.easeOut' });
      this.tweens.add({ targets: swirl, angle: -540, duration: 1800 });
      foes.forEach((u, i) => this.tweens.add({ targets: u, x: cx + (i - 1) * 22, y: cy + 6, duration: 1000, ease: 'Quad.easeIn' }));
      this.tweens.add({ targets: foes, angle: { from: -9, to: 9 }, delay: 1000, duration: 120, yoyo: true, repeat: 3 });
      this.tweens.add({ targets: swirl, alpha: 0, delay: 1400, duration: 500 });
      this.time.delayedCall(2600, loop);
    };
    this.time.delayedCall(400, loop);
  }

  // ---- 6. 로비와 트로피 ----
  page5() {
    const { REWARDS } = CONFIG;
    this.pageTitle.setText('⑥ 로비와 트로피');
    this.pageBody.setText(`'전투'에서 이기면 🏆 +${REWARDS.win.trophies}, 지면 조금 내려가요.
트로피를 모으면 새 카드가 열리고
${CONFIG.ARENAS[1].from}·${CONFIG.ARENAS[2].from}에서 새 아레나로 가요.
'연습'은 트로피가 바뀌지 않아요.`);
    const W = CONFIG.WIDTH;
    // 아래 탭 3개
    const tabs = [['🃏', '카드', '연 카드 보기'], ['⚔️', '전투', '전투·연습·친구'], ['🏆', '트로피 길', '보상 받기']];
    tabs.forEach(([icon, label, sub], i) => {
      const x = W / 2 + (i - 1) * 190;
      const g = this.add.graphics();
      g.fillStyle(i === 1 ? 0x2e3566 : 0x1b2040, 1);
      g.fillRoundedRect(x - 85, 290, 170, 130, 20);
      g.lineStyle(4, i === 1 ? 0xffd23f : 0x3b4270, 1);
      g.strokeRoundedRect(x - 85, 290, 170, 130, 20);
      const t1 = this.add.text(x, 330, icon, { fontSize: '40px', padding: { x: 8, y: 6 } }).setOrigin(0.5);
      const t2 = this.add.text(x, 378, label, { fontFamily: CONFIG.FONT, fontSize: '25px', fontStyle: 'bold', color: '#ffd23f' }).setOrigin(0.5);
      const t3 = this.add.text(x, 446, sub, { fontFamily: CONFIG.FONT, fontSize: '20px', color: '#c9cfe8' }).setOrigin(0.5);
      this.stage.add([g, t1, t2, t3]);
    });
    // 트로피 길: 0 → 30 → 90 → 160 (카드가 하나씩 열림)
    const steps = [[0, null], [30, 'mage'], [90, 'scout'], [160, 'griffon']];
    const line = this.add.graphics();
    line.lineStyle(8, 0x3b4270, 1);
    line.lineBetween(150, 600, W - 150, 600);
    this.stage.add(line);
    const xs = steps.map((_, i) => 150 + i * ((W - 300) / 3));
    steps.forEach(([at, key], i) => {
      const circ = this.add.circle(xs[i], 600, 34, 0x2e3566).setStrokeStyle(4, 0x1d1f33);
      const num = this.add.text(xs[i], 600, String(at), {
        fontFamily: CONFIG.FONT, fontSize: '24px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 4,
      }).setOrigin(0.5);
      this.stage.add([circ, num]);
      if (key) {
        const img = this.add.image(xs[i], 690, UNITS[key].art).setAlpha(0.35);
        img.setScale(Math.min(64 / img.width, 64 / img.height));
        this.stage.add(img);
        circ.unit = img;
      }
      steps[i].circ = circ;
    });
    const chip = this.add.text(xs[0], 530, '🏆', { fontSize: '44px', padding: { x: 8, y: 6 } }).setOrigin(0.5);
    this.stage.add(chip);
    let i = 0;
    const step = () => {
      i = (i + 1) % steps.length;
      if (i === 0) {
        steps.forEach((st) => { st.circ.setFillStyle(0x2e3566); if (st.circ.unit) st.circ.unit.setAlpha(0.35).setScale(st.circ.unit.scale); });
        chip.x = xs[0];
        steps[0].circ.setFillStyle(0xffb020);
        this.time.delayedCall(700, step);
        return;
      }
      this.tweens.add({
        targets: chip, x: xs[i], duration: 600, ease: 'Cubic.easeInOut',
        onComplete: () => {
          const c = steps[i].circ;
          c.setFillStyle(0xffb020);
          if (c.unit) {
            const s0 = c.unit.scale;
            c.unit.setAlpha(1).setScale(s0 * 1.5);
            this.tweens.add({ targets: c.unit, scale: s0, duration: 260, ease: 'Back.easeOut' });
          }
          this.time.delayedCall(500, step);
        },
      });
    };
    steps[0].circ.setFillStyle(0xffb020);
    this.time.delayedCall(600, step);
  }
}
