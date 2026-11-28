// 판 시작: 무작위 카드 6장 중 4장을 고른다.
class DraftScene extends Phaser.Scene {
  constructor() {
    super('Draft');
  }

  // 무작위 카드 n장. 유닛 종류가 n보다 적으면 종류마다 고르게 반복해서 채운다.
  static deal(n = CONFIG.DRAFT_OFFER) {
    const keys = Object.keys(UNITS);
    let pool = [];
    while (pool.length < n) pool = pool.concat(keys);
    if (keys.length >= n) pool = keys.slice();
    return Phaser.Utils.Array.Shuffle(pool.slice()).slice(0, n);
  }

  create() {
    const { WIDTH, HEIGHT } = CONFIG;
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x14182b).setOrigin(0);
    // 배경 장식 줄무늬
    const g = this.add.graphics();
    for (let i = 0; i < 14; i++) {
      g.fillStyle(i % 2 ? 0x181d35 : 0x14182b, 1);
      g.fillRect(0, i * 100, WIDTH, 100);
    }

    this.add.text(WIDTH / 2, 130, '랜덤 로얄', {
      fontFamily: CONFIG.FONT, fontSize: '84px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 12,
    }).setOrigin(0.5);
    this.add.text(WIDTH / 2, 225, '이번 판에 쓸 카드 4장을 고르세요', {
      fontFamily: CONFIG.FONT, fontSize: '32px', color: '#ffffff',
    }).setOrigin(0.5);
    this.countText = this.add.text(WIDTH / 2, 280, '', {
      fontFamily: CONFIG.FONT, fontSize: '30px', fontStyle: 'bold', color: '#9fb4ff',
    }).setOrigin(0.5);

    this.offer = DraftScene.deal();
    this.selected = []; // 고른 카드 칸 번호 (순서대로)
    this.cards = [];

    const cols = [140, 360, 580];
    const rows = [490, 800];
    this.offer.forEach((key, i) => {
      const x = cols[i % 3];
      const y = rows[Math.floor(i / 3)];
      const card = createCardView(this, x, y, key, 200, true);
      const glow = this.add.graphics();
      glow.lineStyle(10, 0xffd23f, 1);
      glow.strokeRoundedRect(-card.cardW / 2 - 8, -card.cardH / 2 - 8, card.cardW + 16, card.cardH + 16, 26);
      glow.setVisible(false);
      card.addAt(glow, 0);
      const badge = this.add.circle(card.cardW / 2 - 18, -card.cardH / 2 + 18, 26, 0xffd23f).setStrokeStyle(5, 0x1d1f33).setVisible(false);
      const badgeText = this.add.text(badge.x, badge.y, '', {
        fontFamily: CONFIG.FONT, fontSize: '30px', fontStyle: 'bold', color: '#1d1f33',
      }).setOrigin(0.5).setVisible(false);
      card.add([badge, badgeText]);
      card.glow = glow;
      card.badge = badge;
      card.badgeText = badgeText;

      card.frame.setInteractive({ useHandCursor: true });
      card.frame.on('pointerup', () => this.toggle(i));
      this.cards.push(card);
    });

    this.startBtn = createButton(this, WIDTH / 2, 1080, 380, 110, '전투 시작!', () => this.startBattle());
    this.add.text(WIDTH / 2, 1180, '카드에는 레벨이 없어요. 실력으로만 겨뤄요!', {
      fontFamily: CONFIG.FONT, fontSize: '24px', color: '#8a93b8',
    }).setOrigin(0.5);

    this.refresh();
  }

  toggle(i) {
    const at = this.selected.indexOf(i);
    if (at >= 0) {
      this.selected.splice(at, 1);
    } else if (this.selected.length < CONFIG.HAND_SIZE) {
      this.selected.push(i);
      this.tweens.add({ targets: this.cards[i], scale: 1.06, duration: 90, yoyo: true });
    } else {
      this.cameras.main.shake(120, 0.004);
    }
    this.refresh();
  }

  refresh() {
    this.cards.forEach((card, i) => {
      const order = this.selected.indexOf(i);
      const on = order >= 0;
      card.glow.setVisible(on);
      card.badge.setVisible(on);
      card.badgeText.setVisible(on).setText(on ? String(order + 1) : '');
      card.setAlpha(on || this.selected.length < CONFIG.HAND_SIZE ? 1 : 0.55);
    });
    this.countText.setText(`${this.selected.length} / ${CONFIG.HAND_SIZE}`);
    this.startBtn.setEnabled(this.selected.length === CONFIG.HAND_SIZE);
  }

  startBattle() {
    const deck = this.selected.map((i) => this.offer[i]);
    this.scene.start('Battle', { deck });
  }
}
