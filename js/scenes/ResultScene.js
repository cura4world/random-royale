// 승리 / 패배 / 무승부 화면. 전투 화면 위에 겹쳐서 띄운다.
class ResultScene extends Phaser.Scene {
  constructor() {
    super('Result');
  }

  create(data) {
    const { WIDTH, HEIGHT } = CONFIG;
    this.data_ = data;
    const look = {
      win: { title: '승리!', color: '#ffd23f', panel: 0x2d3a7a },
      lose: { title: '패배...', color: '#9fb4ff', panel: 0x3a2d4f },
      draw: { title: '무승부', color: '#ffffff', panel: 0x2f3550 },
    }[data.result];

    let reason;
    if (data.reason === 'tower') {
      reason = data.result === 'win' ? '상대 탑을 무너뜨렸어요!' : '내 탑이 무너졌어요';
    } else {
      reason = `시간 종료 — 탑 체력 ${data.playerHp} : ${data.enemyHp}`;
    }

    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x000000, 0.6).setOrigin(0).setInteractive(); // 뒤 화면 터치 막기

    const panel = this.add.container(WIDTH / 2, HEIGHT / 2 - 40);
    const g = this.add.graphics();
    g.fillStyle(0x1d1f33, 1);
    g.fillRoundedRect(-300, -300, 600, 720, 36);
    g.fillStyle(look.panel, 1);
    g.fillRoundedRect(-290, -290, 580, 700, 30);
    const title = this.add.text(0, -190, look.title, {
      fontFamily: CONFIG.FONT, fontSize: '110px', fontStyle: 'bold', color: look.color, stroke: '#1d1f33', strokeThickness: 14,
    }).setOrigin(0.5);
    const reasonText = this.add.text(0, -70, reason, {
      fontFamily: CONFIG.FONT, fontSize: '30px', fontStyle: 'bold', color: '#ffffff',
    }).setOrigin(0.5);
    const s = data.stats.player;
    const statText = this.add.text(0, 0, `소환한 유닛 ${s.spawned}   ·   합체 ${s.merges}회`, {
      fontFamily: CONFIG.FONT, fontSize: '26px', color: '#c9cfe8',
    }).setOrigin(0.5);
    panel.add([g, title, reasonText, statText]);

    const again = createButton(this, 0, 120, 440, 100, '같은 카드로 다시', () => this.restart(true));
    const fresh = createButton(this, 0, 240, 440, 100, '새 카드 뽑기', () => this.restart(false), 0x4c7cf0);
    const home = createButton(this, 0, 350, 300, 76, '처음 화면', () => this.goTitle(), 0x5a5f8a);
    panel.add([again, fresh, home]);
    // 결과 화면이 뜬 뒤 0.8초는 버튼이 눌리지 않게 (전투 중 누르던 손가락에 잘못 눌림 막기)
    [again, fresh, home].forEach((b) => b.lockFor(CONFIG.RESULT_LOCK_MS));

    panel.setScale(0.3);
    this.tweens.add({ targets: panel, scale: 1, duration: 450, ease: 'Back.easeOut' });
    this.tweens.add({ targets: title, angle: { from: -4, to: 4 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    if (data.result === 'win') this.confetti();
    SOUND.play(this, data.result); // win / lose / draw 짧은 음악
  }

  confetti() {
    const colors = [0xffd23f, 0x3b82f6, 0xef4444, 0x5fd068, 0xc04cf5, 0xffffff];
    for (let i = 0; i < 60; i++) {
      const p = this.add.image(Phaser.Math.Between(0, CONFIG.WIDTH), Phaser.Math.Between(-400, -20), 'fx_spark')
        .setTint(Phaser.Utils.Array.GetRandom(colors)).setScale(Phaser.Math.FloatBetween(0.6, 1.3), Phaser.Math.FloatBetween(0.3, 0.8));
      this.tweens.add({
        targets: p,
        y: CONFIG.HEIGHT + 40,
        x: p.x + Phaser.Math.Between(-80, 80),
        angle: Phaser.Math.Between(-360, 360),
        duration: Phaser.Math.Between(1800, 3200),
        delay: Phaser.Math.Between(0, 600),
        onComplete: () => p.destroy(),
      });
    }
  }

  goTitle() {
    this.scene.stop('Battle');
    this.scene.start('Title');
  }

  restart(sameDeck) {
    this.scene.stop('Battle');
    if (sameDeck) this.scene.start('Battle', { deck: this.data_.deck, enemyDeck: this.data_.enemyDeck });
    else this.scene.start('Draft');
  }
}
