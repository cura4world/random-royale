// 친구 대결 카드 고르기: "같은 3장을 동시에 고르기".
// 라운드마다 방장 폰이 3장을 정해 두 폰에 똑같이 보여 주고, 둘이 동시에 1장씩 고른다.
// 둘 다 고르면 다음 라운드. 15초 안에 안 고르면 자동으로 고른다. 같은 카드는 덱에 2장까지(이미 2장이면 그 카드는 흐리게).
// 4라운드가 끝나면 서로의 덱을 보여 주고, 둘 다 "준비 완료"를 누르면 방장 폰이 전투를 시작한다.
// 화면 모양은 혼자 하기 카드 고르기(DraftScene)를 그대로 이어받는다.
class DuelDraftScene extends DraftScene {
  constructor() {
    super('DuelDraft');
  }

  create() {
    SCREEN.fit(this); // 폰 비율만큼 늘어난 화면에서 기준 화면(720x1280)을 가운데로 (js/screen.js)
    // Phaser 는 화면 객체를 다시 쓰므로 지난 판의 값이 남지 않게 모두 처음으로
    this.startBtn = null;
    this.leaveBox = null;
    this.oppText = null;
    this.timerText = null;
    this.starting = false;
    this.readyAt = 0;
    this.offer = null;
    this.round = 0;
    this.sent = 0;            // 내가 보낸 고르기 수
    this.oppPicks = [];
    this.offers = {};
    this.deadline = 0;
    this.readySent = false;
    this.oppReady = false;
    this.gone = false;
    NET.clearQueue(['s', 'end', 'nak', 'again']);
    super.create(); // 화면을 만들고 nextRound() 를 부른다 (아래에서 바꿔 씀)

    const { WIDTH } = CONFIG;
    this.oppText = this.add.text(WIDTH / 2, this.hy + 262, '', {
      fontFamily: CONFIG.FONT, fontSize: '24px', fontStyle: 'bold', color: '#ff9b9b',
    }).setOrigin(0.5);
    this.timerText = this.add.text(WIDTH - 40, this.hy + 170, '', {
      fontFamily: CONFIG.FONT, fontSize: '30px', fontStyle: 'bold', color: '#ffd23f',
    }).setOrigin(1, 0.5);
    this.ov = DUEL.overlay(this);
    if (this.offer) this.refreshOpp();

    NET.handle(this, {
      offer: (m) => this.onOffer(m),
      pick: (m) => this.onPick(m),
      ready: () => { this.oppReady = true; this.checkReady(); },
      start: (m) => DUEL.onStart(this, m),
    });
    DUEL.watchEnd(this, (st) => this.onGone(st));
    NET.onStatus(this, (st) => {
      if (this.gone) return;
      if (st === 'waiting') this.ov.show('연결을 기다리는 중', '20초 안에 다시 연결되면 이어서 해요.', true);
      else if (st === 'ok' || st === 'away') this.ov.hide();
    });
  }

  goBack() {
    DUEL.leave(this);
  }

  // DraftScene 이 처음에 한 번, 그리고 내가 1장을 고를 때마다(카드가 덱 칸에 들어간 뒤) 부른다
  nextRound() {
    if (this.deck.length > this.sent) {
      const key = this.deck[this.deck.length - 1];
      NET.send({ t: 'pick', r: this.round, k: key });
      this.sent += 1;
      this.deadline = 0;
      this.timerText.setText('');
      this.helpText.setText(`${PROFILE.josa(DUEL.oppLabel(), '이', '가')} 고르는 중…`);
      this.tryAdvance();
      return;
    }
    if (NET.role === 'host') this.sendOffer();
    else {
      this.roundText.setText(`${this.round + 1} / ${CONFIG.DRAFT_ROUNDS} 라운드`);
      this.helpText.setText('카드를 받는 중…');
    }
  }

  sendOffer() {
    const offer = Phaser.Utils.Array.Shuffle(Object.keys(UNITS).slice()).slice(0, CONFIG.DRAFT_CHOICES);
    this.offers[this.round] = offer;
    NET.send({ t: 'offer', r: this.round, c: offer });
    this.showOffer();
  }

  onOffer(m) {
    this.offers[m.r] = m.c;
    if (m.r === this.round && this.sent === this.round) this.showOffer();
  }

  // 같은 카드가 덱에 이미 2장이면 고를 수 없다
  canTake(key) {
    return this.deck.filter((k) => k === key).length < CONFIG.DECK_MAX_COPIES;
  }

  showOffer() {
    const r = this.round;
    const offer = this.offers[r];
    if (!offer || this.offerCards.length || this.busy) return;
    this.offer = offer;
    this.roundText.setText(`${r + 1} / ${CONFIG.DRAFT_ROUNDS} 라운드`);
    this.helpText.setText(`${PROFILE.josa(DUEL.oppLabel(), '과', '와')} 같은 카드예요. 1장을 누르세요 (같은 카드는 2장까지)`);
    this.refreshOpp();
    const xs = [125, 360, 595];
    this.offerCards = offer.map((key, i) => {
      const card = createCardView(this, xs[i], 500, key, 200, true);
      if (this.canTake(key)) {
        card.frame.setInteractive({ useHandCursor: true });
        card.frame.on('pointerup', () => this.pick(i));
      } else {
        card.setAlpha(0.35);
        card.add(this.add.text(0, 120, '2장 다 있음', {
          fontFamily: CONFIG.FONT, fontSize: '22px', fontStyle: 'bold', color: '#ffb0b0', stroke: '#1d1f33', strokeThickness: 5,
        }).setOrigin(0.5));
      }
      const a = card.alpha;
      card.setScale(0.2).setAlpha(0);
      this.tweens.add({ targets: card, scale: 1, alpha: a, duration: 260, delay: i * 70, ease: 'Back.easeOut' });
      return card;
    });
    this.deadline = performance.now() + CONFIG.NET.DRAFT_SECONDS * 1000;
  }

  // 시간이 다 되면 고를 수 있는 카드 중 아무거나
  autoPick() {
    if (!this.offer || this.busy) return;
    const ok = this.offer.map((k, i) => (this.canTake(k) ? i : -1)).filter((i) => i >= 0);
    if (ok.length) this.pick(Phaser.Utils.Array.GetRandom(ok));
  }

  pick(i, instant = false) {
    if (this.offer && !this.canTake(this.offer[i])) return;
    super.pick(i, instant);
  }

  onPick(m) {
    this.oppPicks[m.r] = m.k;
    this.refreshOpp();
    this.tryAdvance();
  }

  refreshOpp() {
    if (!this.oppText) return; // 화면을 만드는 중
    if (this.round >= CONFIG.DRAFT_ROUNDS) { this.oppText.setText(''); return; }
    const done = this.oppPicks[this.round] !== undefined;
    this.oppText.setText(done ? `${DUEL.oppLabel()}: ✓ 골랐어요` : `${DUEL.oppLabel()}: 고르는 중…`);
    this.oppText.setColor(done ? '#7ee08a' : '#ff9b9b');
  }

  tryAdvance() {
    const r = this.round;
    if (this.sent <= r || this.oppPicks[r] === undefined) return;
    this.round += 1;
    if (this.round >= CONFIG.DRAFT_ROUNDS) {
      this.enemyDeck = this.oppPicks.slice(0, CONFIG.DRAFT_ROUNDS);
      this.oppText.setText('');
      this.showDecks();
      return;
    }
    this.refreshOpp();
    if (NET.role === 'host') this.sendOffer();
    else {
      this.roundText.setText(`${this.round + 1} / ${CONFIG.DRAFT_ROUNDS} 라운드`);
      this.helpText.setText('카드를 받는 중…');
      this.showOffer();
    }
  }

  // 덱 공개: 친구 덱 + 준비 완료 버튼 (20초 지나면 자동으로 준비 완료)
  showDecks() {
    const { WIDTH } = CONFIG;
    this.roundText.setText('덱 완성!');
    SOUND.play(this, 'deck_reveal');
    this.helpText.setText(`${PROFILE.josa(DUEL.oppLabel(), '과', '와')}의 전적: ${PROFILE.recordText(NET.oppId)}. 작전을 세워 보세요`);
    this.add.text(WIDTH / 2, 300, `${DUEL.oppLabel()}의 덱`, {
      fontFamily: CONFIG.FONT, fontSize: '28px', fontStyle: 'bold', color: '#ff9b9b',
    }).setOrigin(0.5);
    this.enemyDeck.forEach((key, i) => {
      const c = createCardView(this, this.slotX(i), 470, key, this.slotW);
      c.setScale(0.2).setAlpha(0);
      this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 260, delay: i * 90, ease: 'Back.easeOut' });
    });
    this.add.text(WIDTH / 2, 640, 'VS', {
      fontFamily: CONFIG.FONT, fontSize: '72px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 10,
    }).setOrigin(0.5);
    this.startBtn = createButton(this, WIDTH / 2, Math.min(SCREEN.SAFE_BOTTOM - 150, this.slotY + 200 + Math.round(Math.max(0, SCREEN.EXTRA) * 0.1)), 420, 110, '준비 완료!', () => this.sendReady());
    this.readyAt = performance.now() + CONFIG.NET.READY_SECONDS * 1000;
  }

  sendReady() {
    if (this.readySent) return;
    this.readySent = true;
    NET.send({ t: 'ready' });
    this.startBtn.setEnabled(false);
    this.startBtn.label.setText(this.oppReady ? '시작해요!' : '기다리는 중…');
    this.checkReady();
  }

  checkReady() {
    if (this.readySent && this.startBtn) this.startBtn.label.setText(this.oppReady ? '시작해요!' : '기다리는 중…');
    if (!this.readySent || !this.oppReady || NET.role !== 'host' || this.starting) return;
    this.starting = true;
    DUEL.state.hostDeck = this.deck.slice();
    DUEL.state.guestDeck = this.enemyDeck.slice();
    this.time.delayedCall(400, () => DUEL.startBattle(this));
  }

  onGone(st) {
    if (this.gone) return;
    this.gone = true;
    this.deadline = 0;
    const [t, s] = DUEL.goneText(st);
    this.ov.show(t, s);
    this.ov.button('처음 화면', () => DUEL.leave(this), 0x5a5f8a);
  }

  update() {
    if (this.gone) return;
    const now = performance.now();
    if (this.deadline && this.offer && !this.busy) {
      const left = Math.ceil((this.deadline - now) / 1000);
      this.timerText.setText(left > 0 ? String(left) : '');
      this.timerText.setColor(left <= 5 ? '#ff6b6b' : '#ffd23f');
      if (left <= 0) this.autoPick();
    }
    if (this.startBtn && !this.readySent) {
      const left = Math.ceil((this.readyAt - now) / 1000);
      this.startBtn.label.setText(`준비 완료! (${Math.max(0, left)})`);
      if (left <= 0) this.sendReady();
    }
  }
}
