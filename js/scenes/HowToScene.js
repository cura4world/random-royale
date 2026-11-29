// 사용법: 넘겨 보는 4장. 시작 화면 위에 겹쳐 띄운다. 처음 열 때 한 번 자동으로 나온다.
class HowToScene extends Phaser.Scene {
  constructor() {
    super('HowTo');
  }

  create() {
    const { WIDTH, HEIGHT } = CONFIG;
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x000000, 0.72).setOrigin(0).setInteractive(); // 뒤 화면 터치 막기

    const g = this.add.graphics();
    g.fillStyle(0x1d1f33, 1);
    g.fillRoundedRect(30, 120, WIDTH - 60, 1040, 36);
    g.fillStyle(0x262c52, 1);
    g.fillRoundedRect(40, 130, WIDTH - 80, 1020, 30);

    this.pageTitle = this.add.text(WIDTH / 2, 210, '', {
      fontFamily: CONFIG.FONT, fontSize: '52px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 8,
    }).setOrigin(0.5);
    this.pageBody = this.add.text(WIDTH / 2, 795, '', {
      fontFamily: CONFIG.FONT, fontSize: '29px', color: '#ffffff', align: 'center', lineSpacing: 10, wordWrap: { width: 580 },
    }).setOrigin(0.5, 0);
    this.stage = this.add.container(0, 0); // 페이지마다 바뀌는 그림

    this.dots = [0, 1, 2, 3].map((i) => this.add.circle(WIDTH / 2 + (i - 1.5) * 34, 1022, 9, 0x4a5285));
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
    if (this.page >= 3) this.close();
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
    if (p < 0 || p > 3) return;
    this.page = p;
    this.tweens.killAll();
    this.time.removeAllEvents(); // 앞 페이지의 반복 연출 멈추기
    this.stage.removeAll(true);
    this.dots.forEach((d, i) => d.setFillStyle(i === p ? 0xffd23f : 0x4a5285));
    this.prevBtn.setVisible(p > 0);
    this.nextBtn.label.setText(p === 3 ? '시작하기!' : '다음');
    [this.page1, this.page2, this.page3, this.page4][p].call(this);
  }

  // ---- 1. 카드 고르기 ----
  page1() {
    this.pageTitle.setText('① 카드 4장 고르기');
    this.pageBody.setText('라운드마다 3장 중 1장을 골라\n덱 4장을 만들어요.\n컴퓨터 덱도 미리 볼 수 있어요.');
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
    const hand = this.add.text(W / 2 + 20, 730, '👆', { fontSize: '64px' }).setOrigin(0.3, 0);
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
    this.pageBody.setText('상대 탑을 먼저 부수면 승리!\n2분이 지나면 탑 체력이 많은 쪽이 이겨요.\n그리폰은 하늘을 날아서\n궁수·마법사·탑만 때릴 수 있어요.');
    const W = CONFIG.WIDTH;
    const tower = this.add.image(W / 2 - 110, 560, 'tower_enemy');
    tower.setScale(230 / tower.height);
    const griffon = this.add.image(W / 2 + 130, 470, UNITS.griffon.art);
    griffon.setScale(110 / griffon.width);
    const archer = this.add.image(W / 2 + 150, 650, UNITS.archer.art);
    archer.setScale(80 / archer.width);
    this.stage.add([tower, griffon, archer]);
    this.tweens.add({ targets: griffon, y: 450, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }
}
