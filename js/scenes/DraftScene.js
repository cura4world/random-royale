// 카드 고르기 (4라운드 드래프트).
// 라운드마다 무작위 카드 4장 중 2장을 골라 덱 8장을 만든다. 같은 카드는 최대 2장(연 카드가 적으면 더, deckMaxCopies).
// 컴퓨터도 같은 규칙으로 덱을 만들고, 다 고르면 서로의 덱을 보여 준 뒤 전투를 시작한다.
class DraftScene extends Phaser.Scene {
  constructor(key = 'Draft') {
    super(key); // 친구 대결 카드 고르기(DuelDraftScene)가 이 화면을 이어받아 쓴다
  }

  // 한 라운드에 보여 줄 카드: 서로 다른 종류 DRAFT_CHOICES 장. 덱에 이미 최대 장수만큼 있는 카드는 빼고.
  //   pool = 나올 수 있는 카드 (혼자 하기 = 연 카드 PROGRESS.pool()). 없으면 드래프트에 나오는 UNITS 전부 (친구 대결·자동 대전 도구)
  static offer(deck = [], pool = null) {
    const all = pool || Object.keys(UNITS).filter((k) => !UNITS[k].token);
    const max = deckMaxCopies(pool);
    const keys = all.filter((k) => deck.filter((x) => x === k).length < max);
    return Phaser.Utils.Array.Shuffle(keys.slice()).slice(0, CONFIG.DRAFT_CHOICES);
  }

  // 혼자 하기: 로비가 { levelKey, practice, ranked } 를 넘긴다
  //   "전투" = ranked (아레나 기준 난이도, 트로피·골드가 바뀜) / "연습" = practice (고른 난이도, 트로피 변화 없음)
  init(data) {
    this.solo = { levelKey: (data && data.levelKey) || null, practice: !!(data && data.practice), ranked: !!(data && data.ranked) };
  }

  // 이 화면에서 나올 수 있는 카드: 혼자 하기는 연 카드만 (내 덱·컴퓨터 덱 모두), 친구 대결은 전부
  cardPool() {
    return this.scene.key === 'Draft' ? PROGRESS.pool() : null;
  }

  // 덱 칸 8개: 4장씩 두 줄
  slotPos(i) {
    return { x: 105 + (i % 4) * 170, y: this.slotTop + Math.floor(i / 4) * this.slotGap };
  }

  create() {
    SCREEN.fit(this); // 폰 비율만큼 늘어난 화면에서 기준 화면(720x1280)을 가운데로 (js/screen.js)
    const { WIDTH } = CONFIG;
    fadeInScene(this);
    this.leaveBox = null;
    const lk = this.solo && this.solo.levelKey;
    this.levelKey = lk && CONFIG.AI.LEVELS[lk] ? lk : SETTINGS.level();
    this.add.rectangle(0, SCREEN.TOP, WIDTH, SCREEN.H, 0x14182b).setOrigin(0);
    const g = this.add.graphics();
    for (let y = Math.floor(SCREEN.TOP / 100) * 100, i = 0; y < SCREEN.BOTTOM; y += 100, i++) {
      g.fillStyle(i % 2 ? 0x181d35 : 0x14182b, 1);
      g.fillRect(0, y, WIDTH, 100);
    }
    // 폰이 길면 제목 줄은 화면 위(노치 아래)로 올리고, 내 덱 칸은 조금 내린다
    const hy = SCREEN.SAFE_TOP;
    this.hy = hy;
    const dy = Math.round(Math.max(0, SCREEN.EXTRA) * 0.3);

    this.add.text(WIDTH / 2, hy + 92, '카드 고르기', {
      fontFamily: CONFIG.FONT, fontSize: '64px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 10,
    }).setOrigin(0.5);
    // 처음 화면으로 돌아가기
    const back = this.add.text(36, hy + 92, '‹', {
      fontFamily: CONFIG.FONT, fontSize: '72px', fontStyle: 'bold', color: '#9fb4ff',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    back.on('pointerup', () => this.askLeave());
    SOUND.ensureMusic(this);
    SOUND.music(this, 'music_menu');
    SOUND.addMuteButton(this, WIDTH - 46, hy + 92);
    this.roundText = this.add.text(WIDTH / 2, hy + 170, '', {
      fontFamily: CONFIG.FONT, fontSize: '32px', fontStyle: 'bold', color: '#ffffff',
    }).setOrigin(0.5);
    this.helpText = this.add.text(WIDTH / 2, hy + 216, '', {
      fontFamily: CONFIG.FONT, fontSize: '24px', color: '#9fb4ff',
    }).setOrigin(0.5);

    // 내 덱 칸 8개 (아래, 두 줄)
    this.add.text(WIDTH / 2, dy + 660, '내 덱', {
      fontFamily: CONFIG.FONT, fontSize: '28px', fontStyle: 'bold', color: '#c9cfe8',
    }).setOrigin(0.5);
    this.slotW = 112;
    this.slotTop = dy + 772;
    this.slotGap = 168;
    const sg = this.add.graphics();
    for (let i = 0; i < CONFIG.DECK_SIZE; i++) {
      const p = this.slotPos(i);
      sg.lineStyle(4, 0x3b4270, 1);
      sg.fillStyle(0x1b2040, 1);
      const h = this.slotW * 1.37;
      sg.fillRoundedRect(p.x - this.slotW / 2, p.y - h / 2, this.slotW, h, 14);
      sg.strokeRoundedRect(p.x - this.slotW / 2, p.y - h / 2, this.slotW, h, 14);
      this.add.text(p.x, p.y, String(i + 1), {
        fontFamily: CONFIG.FONT, fontSize: '36px', fontStyle: 'bold', color: '#3b4270',
      }).setOrigin(0.5);
    }

    this.deck = [];
    this.enemyDeck = [];
    this.offerCards = [];
    this.roundPicks = 0;   // 이번 라운드에 고른 수
    this.busy = false;
    this.nextRound();
  }

  goBack() {
    goScene(this, 'Title');
  }

  onBack() {
    this.askLeave();
  }

  // 정말 나갈까요? (다시 누르면 창 닫기)
  askLeave() {
    if (this.leaveBox && this.leaveBox.open) { this.leaveBox.close(); return; }
    const duel = this.scene.key === 'DuelDraft';
    this.leaveBox = confirmBox(this, {
      title: '정말 나갈까요?',
      sub: duel ? `${PROFILE.josa(DUEL.oppLabel(), '과', '와')}의 대결이 끝나요.` : '고른 카드는 사라져요.',
      okLabel: '나가기',
      cancelLabel: '계속하기',
      onOk: () => this.goBack(),
    });
  }

  // 같은 카드가 덱에 이미 최대 장수면 고를 수 없다
  canTake(key) {
    return this.deck.filter((k) => k === key).length < deckMaxCopies(this.cardPool());
  }

  pickHelp() {
    const left = CONFIG.DRAFT_PICKS - this.roundPicks;
    return `마음에 드는 카드 ${left}장을 더 누르세요`;
  }

  nextRound() {
    const r = Math.floor(this.deck.length / CONFIG.DRAFT_PICKS);
    if (this.deck.length >= CONFIG.DECK_SIZE) {
      this.showDecks();
      return;
    }
    this.roundPicks = 0;
    this.roundText.setText(`${r + 1} / ${CONFIG.DRAFT_ROUNDS} 라운드`);
    this.helpText.setText(`4장 중 ${CONFIG.DRAFT_PICKS}장을 고르세요 (같은 카드는 ${deckMaxCopies(this.cardPool())}장까지)`);
    const pool = this.cardPool();
    this.offer = DraftScene.offer(this.deck, pool);
    // 컴퓨터도 같은 라운드에 자기 카드 2장을 고른다 (보이지 않게, 같은 풀에서)
    EnemyAI.draftRound(this.enemyDeck, pool, this.levelKey);
    this.showOfferCards(this.offer);
  }

  // 보여 줄 카드 늘어놓기 (4장이면 한 줄에 172 간격, 적으면 가운데로)
  showOfferCards(offer) {
    const n = offer.length;
    const w = 160;
    this.offerCards = offer.map((key, i) => {
      const x = CONFIG.WIDTH / 2 + (i - (n - 1) / 2) * 172;
      const card = createCardView(this, x, 470, key, w, true);
      card.key = key;
      card.homeX = x;
      if (this.canTake(key)) {
        card.frame.setInteractive({ useHandCursor: true });
        card.frame.on('pointerup', () => this.pick(this.offerCards.indexOf(card)));
      } else {
        card.setAlpha(0.35);
        card.add(this.add.text(0, 100, '덱에 다 있음', {
          fontFamily: CONFIG.FONT, fontSize: '20px', fontStyle: 'bold', color: '#ffb0b0', stroke: '#1d1f33', strokeThickness: 5,
        }).setOrigin(0.5));
      }
      const a = card.alpha;
      card.setScale(0.2).setAlpha(0);
      this.tweens.add({ targets: card, scale: 1, alpha: a, duration: 260, delay: i * 70, ease: 'Back.easeOut' });
      return card;
    });
  }

  // i 번째 카드를 고른다. instant = 연출 없이 바로 (테스트 도우미용)
  pick(i, instant = false) {
    if (this.busy || !this.offer || i < 0 || i >= this.offerCards.length) return;
    const chosen = this.offerCards[i];
    const key = chosen.key;
    if (!this.canTake(key)) return;
    const slot = this.deck.length;
    if (!instant) { SOUND.play(this, 'card_pick'); HAPTIC.buzz('pick'); }
    this.deck.push(key);
    this.roundPicks += 1;
    this.offerCards.splice(i, 1);
    // 이번 라운드를 다 골랐거나, 남은 카드 중 고를 수 있는 것이 없으면 라운드 끝
    const done = this.roundPicks >= CONFIG.DRAFT_PICKS || !this.offerCards.some((c) => this.canTake(c.key));
    const others = done ? this.offerCards : [];
    if (done) { this.offerCards = []; this.offer = null; }
    else {
      // 남은 카드 중 이제 덱에 다 찬 카드는 흐리게
      this.offerCards.forEach((c) => { if (!this.canTake(c.key)) { c.setAlpha(0.35); c.frame.disableInteractive(); } });
      this.helpText.setText(this.pickHelp());
      // 남은 카드를 가운데로 다시 모은다
      const n = this.offerCards.length;
      this.offerCards.forEach((c, j) => {
        c.homeX = CONFIG.WIDTH / 2 + (j - (n - 1) / 2) * 172;
        if (instant) c.x = c.homeX;
        else this.tweens.add({ targets: c, x: c.homeX, duration: 220, ease: 'Cubic.easeOut' });
      });
    }
    const sp = this.slotPos(slot);

    const placeInSlot = () => {
      chosen.destroy();
      const mini = createCardView(this, sp.x, sp.y, key, this.slotW);
      if (!instant) {
        mini.setScale(1.25);
        this.tweens.add({ targets: mini, scale: 1, duration: 180, ease: 'Back.easeOut' });
      }
    };

    if (instant) {
      others.forEach((c) => c.destroy());
      placeInSlot();
      this.afterPick(done);
      return;
    }
    this.busy = true;
    others.forEach((c) => this.tweens.add({ targets: c, alpha: 0, scale: 0.8, duration: 180, onComplete: () => c.destroy() }));
    this.tweens.add({
      targets: chosen,
      x: sp.x,
      y: sp.y,
      scale: this.slotW / 160,
      duration: 300,
      ease: 'Cubic.easeInOut',
      onComplete: () => {
        placeInSlot();
        this.busy = false;
        this.afterPick(done);
      },
    });
  }

  // 한 장을 덱 칸에 넣은 뒤 (라운드가 끝났으면 다음 라운드)
  afterPick(roundDone) {
    if (roundDone) this.nextRound();
  }

  // 상대 덱 8장 (위쪽, 4장씩 두 줄)
  showEnemyDeck(label) {
    const { WIDTH } = CONFIG;
    this.add.text(WIDTH / 2, 272, label, {
      fontFamily: CONFIG.FONT, fontSize: '28px', fontStyle: 'bold', color: '#ff9b9b',
    }).setOrigin(0.5);
    this.enemyDeck.forEach((key, i) => {
      const c = createCardView(this, 105 + (i % 4) * 170, 375 + Math.floor(i / 4) * 150, key, 96);
      c.setScale(0.2).setAlpha(0);
      this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 260, delay: i * 60, ease: 'Back.easeOut' });
    });
    this.add.text(WIDTH / 2, 600, 'VS', {
      fontFamily: CONFIG.FONT, fontSize: '64px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 10,
    }).setOrigin(0.5);
  }

  startBtnY() {
    return Math.min(SCREEN.SAFE_BOTTOM - 80, this.slotPos(CONFIG.DECK_SIZE - 1).y + 160 + Math.round(Math.max(0, SCREEN.EXTRA) * 0.1));
  }

  // 다 골랐으면: 컴퓨터 덱을 공개하고 전투 시작 버튼
  showDecks() {
    const { WIDTH } = CONFIG;
    this.roundText.setText('덱 완성!');
    SOUND.play(this, 'deck_reveal');
    this.helpText.setText(`상대(컴퓨터 · ${CONFIG.AI.LEVELS[this.levelKey].label})의 덱이에요. 작전을 세워 보세요`);
    this.showEnemyDeck('컴퓨터 덱');
    this.startBtn = createButton(this, WIDTH / 2, this.startBtnY(), 380, 104, '전투 시작!', () => this.startBattle());
  }

  startBattle() {
    const solo = this.solo || {};
    goScene(this, 'Battle', {
      deck: this.deck.slice(), enemyDeck: this.enemyDeck.slice(), levelKey: this.levelKey, practice: !!solo.practice, ranked: !!solo.ranked,
      levels: PROGRESS.battleLevels(), // 내 카드 레벨 · 컴퓨터 카드 레벨(아레나)
    });
  }
}
