// 친구 대결 카드 고르기: "같은 4장에서 동시에 2장씩 고르기".
// 라운드마다 방장 폰이 4장을 정해 두 폰에 똑같이 보여 주고, 둘이 동시에 2장씩 고른다.
// 둘 다 고르면 다음 라운드. 20초 안에 다 안 고르면 자동으로 고른다. 같은 카드는 덱에 2장까지(이미 2장이면 그 카드는 흐리게).
// 4라운드(덱 8장)가 끝나면 서로의 덱을 보여 주고, 둘 다 "준비 완료"를 누르면 방장 폰이 전투를 시작한다.
// 화면 모양은 혼자 하기 카드 고르기(DraftScene)를 그대로 이어받는다.
//   주고받는 것: offer {r, c:[4장]} · pick {r, k, n(라운드 안 몇 번째), last(라운드 끝이면 1)} · ready · start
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
    this.myDone = [];         // 라운드마다 내가 다 골랐나
    this.oppPicks = [];       // 라운드마다 친구가 고른 카드들
    this.oppDone = [];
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

  // 처음 한 번 (DraftScene.create 가 부른다): 방장은 4장을 정해 보내고, 친구는 기다린다
  nextRound() {
    if (NET.role === 'host') this.sendOffer();
    else {
      this.roundText.setText(`${this.round + 1} / ${CONFIG.DRAFT_ROUNDS} 라운드`);
      this.helpText.setText('카드를 받는 중…');
    }
  }

  sendOffer() {
    const all = Object.keys(UNITS).filter((k) => !UNITS[k].token);
    const offer = Phaser.Utils.Array.Shuffle(all.slice()).slice(0, CONFIG.DRAFT_CHOICES);
    this.offers[this.round] = offer;
    NET.send({ t: 'offer', r: this.round, c: offer });
    this.showOffer();
  }

  onOffer(m) {
    this.offers[m.r] = m.c;
    if (m.r === this.round && !this.myDone[this.round]) this.showOffer();
  }

  showOffer() {
    const r = this.round;
    const offer = this.offers[r];
    if (!offer || this.offerCards.length || this.busy) return;
    this.offer = offer;
    this.roundPicks = 0;
    this.roundText.setText(`${r + 1} / ${CONFIG.DRAFT_ROUNDS} 라운드`);
    this.helpText.setText(`${PROFILE.josa(DUEL.oppLabel(), '과', '와')} 같은 카드예요. ${CONFIG.DRAFT_PICKS}장을 누르세요 (같은 카드는 2장까지)`);
    this.refreshOpp();
    this.showOfferCards(offer);
    // 고를 수 있는 카드가 하나도 없으면 바로 이번 라운드 끝
    if (!this.offerCards.some((c) => this.canTake(c.key))) {
      this.offerCards.forEach((c) => c.destroy());
      this.offerCards = [];
      this.offer = null;
      this.finishRound();
      return;
    }
    this.deadline = performance.now() + CONFIG.NET.DRAFT_SECONDS * 1000;
  }

  // 시간이 다 되면 고를 수 있는 카드 중 아무거나 (남은 수만큼)
  autoPick() {
    if (!this.offer || this.busy) return;
    const ok = this.offerCards.map((c, i) => (this.canTake(c.key) ? i : -1)).filter((i) => i >= 0);
    if (ok.length) this.pick(Phaser.Utils.Array.GetRandom(ok));
  }

  // 한 장을 덱 칸에 넣은 뒤: 친구 폰에 알리고, 라운드를 다 골랐으면 친구를 기다린다
  afterPick(roundDone) {
    const key = this.deck[this.deck.length - 1];
    NET.send({ t: 'pick', r: this.round, k: key, n: this.roundPicks - 1, last: roundDone ? 1 : 0 });
    if (roundDone) this.finishRound();
  }

  finishRound() {
    this.myDone[this.round] = true;
    this.deadline = 0;
    this.timerText.setText('');
    this.helpText.setText(`${PROFILE.josa(DUEL.oppLabel(), '이', '가')} 고르는 중…`);
    // 고를 카드가 없어서 한 장도 안 고르고 끝난 라운드도 친구 폰이 알 수 있게
    if (this.roundPicks === 0) NET.send({ t: 'pick', r: this.round, k: null, n: -1, last: 1 });
    this.tryAdvance();
  }

  onPick(m) {
    if (!this.oppPicks[m.r]) this.oppPicks[m.r] = [];
    if (m.k) this.oppPicks[m.r].push(m.k);
    if (m.last) this.oppDone[m.r] = true;
    this.refreshOpp();
    this.tryAdvance();
  }

  refreshOpp() {
    if (!this.oppText) return; // 화면을 만드는 중
    if (this.round >= CONFIG.DRAFT_ROUNDS) { this.oppText.setText(''); return; }
    const n = (this.oppPicks[this.round] || []).length;
    const done = !!this.oppDone[this.round];
    this.oppText.setText(done ? `${DUEL.oppLabel()}: ✓ 다 골랐어요` : `${DUEL.oppLabel()}: 고르는 중… (${n}/${CONFIG.DRAFT_PICKS})`);
    this.oppText.setColor(done ? '#7ee08a' : '#ff9b9b');
  }

  tryAdvance() {
    const r = this.round;
    if (!this.myDone[r] || !this.oppDone[r]) return;
    this.round += 1;
    if (this.round >= CONFIG.DRAFT_ROUNDS) {
      this.enemyDeck = [].concat(...this.oppPicks.slice(0, CONFIG.DRAFT_ROUNDS).map((x) => x || []));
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

  // 덱 공개: 친구 덱 8장 + 준비 완료 버튼 (20초 지나면 자동으로 준비 완료)
  showDecks() {
    const { WIDTH } = CONFIG;
    this.roundText.setText('덱 완성!');
    SOUND.play(this, 'deck_reveal');
    this.helpText.setText(`${PROFILE.josa(DUEL.oppLabel(), '과', '와')}의 전적: ${PROFILE.recordText(NET.oppId)}. 작전을 세워 보세요`);
    this.showEnemyDeck(`${DUEL.oppLabel()}의 덱`);
    this.startBtn = createButton(this, WIDTH / 2, this.startBtnY(), 420, 104, '준비 완료!', () => this.sendReady());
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
