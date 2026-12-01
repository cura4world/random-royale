// 승리 / 패배 / 무승부 화면. 전투 화면 위에 겹쳐서 띄운다.
class ResultScene extends Phaser.Scene {
  constructor() {
    super('Result');
  }

  create(data) {
    const { WIDTH, HEIGHT } = CONFIG;
    this.data_ = data;
    this.waitText = null;
    this._leaving = false;
    const look = {
      win: { title: '승리!', color: '#ffd23f', panel: 0x2d3a7a },
      lose: { title: '패배...', color: '#9fb4ff', panel: 0x3a2d4f },
      draw: { title: '무승부', color: '#ffffff', panel: 0x2f3550 },
      void: { title: '무효', color: '#c9cfe8', panel: 0x2f3550 }, // 친구 대결 중 연결이 끊김
    }[data.result];

    let reason;
    if (data.result === 'void') {
      reason = data.reason === 'left' ? `${PROFILE.josa(DUEL.oppLabel(), '이', '가')} 나갔어요` : '연결이 끊겨 이번 판은 무효예요';
    } else if (data.reason === 'tower') {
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
    let statLine = data.result === 'void' ? '' : `소환한 유닛 ${s.spawned}   ·   합체 ${s.merges}회`;
    if (data.duel && data.result !== 'void' && NET.oppId) statLine = `${PROFILE.josa(DUEL.oppLabel(), '과', '와')}의 전적 ${PROFILE.recordText(NET.oppId)}`;
    const statText = this.add.text(0, 0, statLine, {
      fontFamily: CONFIG.FONT, fontSize: '26px', color: '#c9cfe8',
    }).setOrigin(0.5);
    panel.add([g, title, reasonText, statText]);

    const buttons = data.duel ? this.duelButtons(panel, data) : [
      createButton(this, 0, 120, 440, 100, '같은 카드로 다시', () => this.restart(true)),
      createButton(this, 0, 240, 440, 100, '새 카드 뽑기', () => this.restart(false), 0x4c7cf0),
      createButton(this, 0, 350, 300, 76, '처음 화면', () => this.goTitle(), 0x5a5f8a),
    ];
    panel.add(buttons);
    // 결과 화면이 뜬 뒤 0.8초는 버튼이 눌리지 않게 (전투 중 누르던 손가락에 잘못 눌림 막기)
    buttons.forEach((b) => b.lockFor(CONFIG.RESULT_LOCK_MS));

    panel.setScale(0.3);
    this.tweens.add({ targets: panel, scale: 1, duration: 450, ease: 'Back.easeOut' });
    this.tweens.add({ targets: title, angle: { from: -4, to: 4 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    if (data.result === 'win') { this.confetti(); HAPTIC.buzz('win'); }
    SOUND.play(this, data.result === 'void' ? 'draw' : data.result); // win / lose / draw 짧은 음악
  }

  // 안드로이드 뒤로 가기: 처음 화면으로 (친구 대결이면 나가기)
  onBack() {
    if (this.data_ && this.data_.duel) DUEL.leave(this);
    else this.goTitle();
  }

  // ---------------- 친구 대결 결과 ----------------
  // 둘 다 같은 버튼(다시 대결 / 새 카드 뽑기)을 누르면 시작한다. 방장 폰이 시작을 정한다.
  duelButtons(panel, data) {
    const goneHome = () => DUEL.leave(this);
    if (data.result === 'void' || !NET.active) {
      return [createButton(this, 0, 240, 300, 90, '처음 화면', goneHome, 0x5a5f8a)];
    }
    this.waitText = this.add.text(0, 58, '', {
      fontFamily: CONFIG.FONT, fontSize: '24px', fontStyle: 'bold', color: '#ffd23f',
    }).setOrigin(0.5);
    panel.add(this.waitText);
    const again = createButton(this, 0, 140, 440, 100, '다시 대결', () => this.choose('same'));
    const fresh = createButton(this, 0, 255, 440, 96, '새 카드 뽑기', () => this.choose('new'), 0x4c7cf0);
    const home = createButton(this, 0, 355, 300, 72, '나가기', goneHome, 0x5a5f8a);
    this.myChoice = null;
    this.oppChoice = null;
    this.going = false;
    NET.handle(this, {
      again: (m) => { this.oppChoice = m.m; this.refreshChoice(); },
      start: (m) => DUEL.onStart(this, m),
      redraft: () => this.goDuelDraft(),
    });
    DUEL.watchEnd(this, (st) => {
      this.waitText.setText(DUEL.goneText(st)[0]);
      again.setEnabled(false);
      fresh.setEnabled(false);
      home.label.setText('처음 화면');
    });
    return [again, fresh, home];
  }

  choose(m) {
    if (this.going) return;
    this.myChoice = m;
    NET.send({ t: 'again', m });
    this.refreshChoice();
  }

  refreshChoice() {
    const name = { same: "'다시 대결'을", new: "'새 카드 뽑기'를" };
    const my = this.myChoice;
    const opp = this.oppChoice;
    const who = DUEL.oppLabel();
    if (my && my === opp) {
      this.waitText.setText('시작해요!');
      if (NET.role === 'host' && !this.going) {
        this.going = true;
        this.time.delayedCall(300, () => {
          if (my === 'same') DUEL.startBattle(this);
          else { NET.send({ t: 'redraft' }); this.goDuelDraft(); }
        });
      }
    } else if (my) {
      this.waitText.setText(opp ? `${PROFILE.josa(who, '은', '는')} ${name[opp]} 골랐어요` : `${PROFILE.josa(who, '을', '를')} 기다리는 중…`);
    } else if (opp) {
      this.waitText.setText(`${PROFILE.josa(who, '이', '가')} ${name[opp]} 골랐어요`);
    }
  }

  goDuelDraft() {
    goScene(this, 'DuelDraft', undefined, ['Battle']);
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
    goScene(this, 'Title', undefined, ['Battle']);
  }

  restart(sameDeck) {
    const d = this.data_;
    const solo = { levelKey: d.levelKey, practice: !!d.practice }; // 전투/연습 그대로 이어서
    if (sameDeck) goScene(this, 'Battle', { deck: d.deck, enemyDeck: d.enemyDeck, ...solo }, ['Battle']);
    else goScene(this, 'Draft', solo, ['Battle']);
  }
}
