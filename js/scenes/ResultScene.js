// 승리 / 패배 / 무승부 화면. 전투 화면 위에 겹쳐서 띄운다.
// 혼자 하기 "전투"(ranked)는 트로피 숫자가 굴러 오르고(내려가고) 골드·승리 상자를 알려 준다.
//   (저장은 전투 화면이 끝날 때 PROGRESS.addMatch 로 이미 했다. 여기서는 보여 주기만)
//   승리 상자와 새 아레나·새 카드 화면, 동전 연출은 로비로 돌아갔을 때 로비가 보여 준다.
class ResultScene extends Phaser.Scene {
  constructor() {
    super('Result');
  }

  create(data) {
    SCREEN.fit(this); // 폰 비율만큼 늘어난 화면에서 기준 화면(720x1280)을 가운데로 (js/screen.js)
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
      reason = data.result === 'win' ? '상대 본진 탑을 무너뜨렸어요!' : '내 본진 탑이 무너졌어요';
    } else if (data.reason === 'overtime') {
      const b = data.broke || { player: 0, enemy: 0 };
      reason = data.result === 'draw' ? `연장전도 무승부 — 깬 탑 ${b.player} : ${b.enemy}` : data.result === 'win' ? '연장전에서 먼저 탑을 깼어요!' : '연장전에서 탑을 먼저 잃었어요';
    } else {
      const b = data.broke || { player: 0, enemy: 0 };
      reason = `시간 종료 — 깬 탑 ${b.player} : ${b.enemy}`;
    }

    this.add.rectangle(0, SCREEN.TOP, WIDTH, SCREEN.H, 0x000000, 0.6).setOrigin(0).setInteractive(); // 뒤 화면 터치 막기

    // 혼자 하기는 보상 줄(트로피·골드 또는 "연습")이 들어가서 글자를 조금 위로 올린다
    const solo = !data.duel && data.result !== 'void';
    const panel = this.add.container(WIDTH / 2, HEIGHT / 2 - 40);
    const g = this.add.graphics();
    drawPanel(g, -290, -290, 580, 700, { fill: look.panel, r: 32, line: shade(look.panel, -0.3) });
    const title = this.add.text(0, solo ? -205 : -190, look.title, {
      fontFamily: CONFIG.FONT, fontSize: '110px', fontStyle: 'bold', color: look.color, stroke: '#1d1f33', strokeThickness: 14,
    }).setOrigin(0.5);
    const reasonText = this.add.text(0, solo ? -108 : -70, reason, {
      fontFamily: CONFIG.FONT, fontSize: '30px', fontStyle: 'bold', color: '#ffffff',
    }).setOrigin(0.5);
    const s = data.stats.player;
    let statLine = data.result === 'void' ? '' : `소환한 유닛 ${s.spawned}   ·   합체 ${s.merges}회`;
    if (data.duel && data.result !== 'void' && NET.oppId) statLine = `${PROFILE.josa(DUEL.oppLabel(), '과', '와')}의 전적 ${PROFILE.recordText(NET.oppId)}`;
    const statText = this.add.text(0, solo ? -62 : 0, statLine, {
      fontFamily: CONFIG.FONT, fontSize: '26px', color: '#c9cfe8',
    }).setOrigin(0.5);
    panel.add([g, title, reasonText, statText]);
    if (solo) this.rewardRows(panel, data);

    // 이긴 "전투"는 로비로 가는 버튼이 상자 받기 (상자는 로비에서 연다. 다시 하기를 눌러도 상자는 저장돼 있다가 로비에서 열림)
    const homeLabel = data.reward && data.reward.chest ? '🎁 상자 받기' : '처음 화면';
    const buttons = data.duel ? this.duelButtons(panel, data) : data.tutorial ? [
      // 길잡이 판 (RR-15): 진짜 전투로 / 처음 화면
      createButton(this, 0, 170, 440, 100, '전투하러 가기!', () => goScene(this, 'Draft', { levelKey: PROGRESS.aiDifficulty(), practice: false, ranked: true }, ['Battle']), 0xf0a81c),
      createButton(this, 0, 290, 300, 80, '처음 화면', () => this.goTitle(), 0x5a5f8a),
    ] : [
      createButton(this, 0, 150, 440, 96, '같은 카드로 다시', () => this.restart(true)),
      createButton(this, 0, 260, 440, 92, '새 카드 뽑기', () => this.restart(false), 0x4c7cf0),
      createButton(this, 0, 358, 300, 72, homeLabel, () => this.goTitle(), data.reward && data.reward.chest ? 0xe8773a : 0x5a5f8a),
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

  // 혼자 하기 보상 줄: 🏆 트로피(굴러 바뀜) +30 / 🪙 골드 또는 🎁 승리 상자. 연습이면 "트로피 변화 없음"
  rewardRows(panel, data) {
    const r = data.reward;
    if (data.tutorial) {
      const g = data.tutReward && data.tutReward.gold;
      panel.add(this.add.text(0, 30, `길잡이 끝!${g ? `  🪙 +${g}` : ''}\n이제 진짜 전투에서 트로피를 모아 봐요`, {
        fontFamily: CONFIG.FONT, fontSize: '30px', fontStyle: 'bold', color: '#ffe066', stroke: '#1d1f33', strokeThickness: 5, align: 'center', lineSpacing: 8,
      }).setOrigin(0.5));
      return;
    }
    if (!r) {
      panel.add(this.add.text(0, 12, data.practice ? '연습 · 트로피 변화 없음' : '', {
        fontFamily: CONFIG.FONT, fontSize: '30px', fontStyle: 'bold', color: '#c9cfe8', stroke: '#1d1f33', strokeThickness: 5,
      }).setOrigin(0.5));
      return;
    }
    // 트로피 칩
    const box = this.add.graphics();
    box.fillStyle(0x0b0e1a, 0.6);
    box.fillRoundedRect(-230, -18, 460, 64, 32);
    box.lineStyle(3, 0xffd23f, 0.8);
    box.strokeRoundedRect(-230, -18, 460, 64, 32);
    const troIcon = ART.fitHeight(this.add.image(-118, 14, 'icon_trophy'), 46); // 트로피 그림 (RR-11)
    const tro = this.add.text(-30, 14, `${r.before}`, {
      fontFamily: CONFIG.FONT, fontSize: '40px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 7,
    }).setOrigin(0.5);
    const sign = r.delta > 0 ? '+' : r.delta < 0 ? '−' : '±';
    const dCol = r.delta > 0 ? '#7ee2a8' : r.delta < 0 ? '#ff9b9b' : '#c9cfe8';
    const dTxt = this.add.text(150, 14, `${sign}${Math.abs(r.delta)}`, {
      fontFamily: CONFIG.FONT, fontSize: '38px', fontStyle: 'bold', color: dCol, stroke: '#1d1f33', strokeThickness: 7,
    }).setOrigin(0.5).setAlpha(0);
    // 골드 / 승리 상자 줄
    let goldLine;
    if (r.chest) goldLine = `🎁 승리 상자 · 🪙 ${r.gold}${r.bonus ? ` + 오늘 첫 승 ${r.bonus}` : ''}`;
    else goldLine = `🪙 +${r.gold}`;
    const goldText = this.add.text(0, 76, goldLine, {
      fontFamily: CONFIG.FONT, fontSize: '27px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 5,
    }).setOrigin(0.5).setAlpha(0);
    if (goldText.width > 540) goldText.setScale(540 / goldText.width);
    panel.add([box, troIcon, tro, dTxt, goldText]);
    if (r.delta === 0 && r.result === 'lose') {
      dTxt.setText('지킴!'); // 아레나 문(하한)에서 더 안 떨어짐
    }

    // 숫자 굴리기 (0.5초 뒤 0.9초 동안)
    const counter = { v: r.before };
    let lastShown = r.before;
    this.tweens.add({ targets: dTxt, alpha: 1, scale: { from: 1.6, to: 1 }, delay: 450, duration: 260, ease: 'Back.easeOut', onStart: () => { if (r.delta) SOUND.play(this, 'tick'); } });
    this.tweens.add({
      targets: counter, v: r.after, delay: 600, duration: r.delta ? 900 : 1, ease: 'Cubic.easeOut',
      onUpdate: () => {
        const v = Math.round(counter.v);
        tro.setText(`${v}`);
        // 숫자가 5씩 넘어갈 때마다 작은 째깍 (굴러가는 느낌, 소리 간격은 sound.js 가 막아 줌)
        if (Math.floor(v / 5) !== Math.floor(lastShown / 5)) SOUND.play(this, 'tick', 0.5);
        lastShown = v;
      },
      onComplete: () => {
        tro.setText(`${r.after}`);
        if (r.delta > 0) {
          this.tweens.add({ targets: tro, scale: { from: 1.25, to: 1 }, duration: 260, ease: 'Back.easeOut' });
          const s0 = troIcon.scaleX; // 아이콘은 자기 크기 기준으로 튕긴다 (scale 1 = 그림 원래 크기 256px)
          this.tweens.add({ targets: troIcon, scale: { from: s0 * 1.25, to: s0 }, duration: 260, ease: 'Back.easeOut' });
          SOUND.play(this, 'coin', 0.8);
        }
      },
    });
    this.tweens.add({ targets: goldText, alpha: 1, y: { from: 96, to: 76 }, delay: 1150, duration: 260, ease: 'Quad.easeOut', onStart: () => SOUND.play(this, 'coin') });
    // 새 아레나·새 카드: 창 위쪽 테두리에 걸친 띠 (자세한 화면은 로비에서)
    if (r.arenaUp || r.newCards.length) {
      const news = this.add.text(0, -300, r.arenaUp ? `✨ 아레나 ${r.arenaUp} 도착!` : '✨ 새 카드 열림!', {
        fontFamily: CONFIG.FONT, fontSize: '30px', fontStyle: 'bold', color: '#1d1f33', backgroundColor: '#ffd23f',
        padding: { x: 22, y: 8 },
      }).setOrigin(0.5).setAlpha(0);
      panel.add(news);
      this.tweens.add({ targets: news, alpha: 1, scale: { from: 1.5, to: 1 }, delay: 1400, duration: 300, ease: 'Back.easeOut' });
    }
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
        y: SCREEN.BOTTOM + 40,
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
    const solo = { levelKey: d.levelKey, practice: !!d.practice, ranked: !!d.ranked }; // 전투/연습 그대로 이어서
    if (solo.ranked) solo.levelKey = PROGRESS.aiDifficulty() || d.levelKey; // 새 아레나·트로피 900에 들어갔으면 컴퓨터도 따라감
    if (sameDeck) goScene(this, 'Battle', { deck: d.deck, enemyDeck: d.enemyDeck, ...solo, levels: PROGRESS.battleLevels() }, ['Battle']);
    else goScene(this, 'Draft', solo, ['Battle']);
  }
}
