// 카드 고르기 (4라운드 드래프트).
// 라운드마다 무작위 카드 3장 중 1장을 골라 덱 4장을 만든다. 같은 카드는 최대 2장.
// 컴퓨터도 같은 규칙으로 덱을 만들고, 다 고르면 서로의 덱을 보여 준 뒤 전투를 시작한다.
class DraftScene extends Phaser.Scene {
  constructor(key = 'Draft') {
    super(key); // 친구 대결 카드 고르기(DuelDraftScene)가 이 화면을 이어받아 쓴다
  }

  // 한 라운드에 보여 줄 카드: 서로 다른 종류 DRAFT_CHOICES 장. 덱에 이미 최대 장수만큼 있는 카드는 빼고.
  //   pool = 나올 수 있는 카드 (혼자 하기 = 연 카드 PROGRESS.pool()). 없으면 UNITS 전부 (친구 대결·자동 대전 도구)
  //   ※ pool 이 없을 때의 계산(키 순서·섞기)은 예전과 똑같아야 한다: 자동 대전 도구 고정 씨앗 비교
  static offer(deck = [], pool = null) {
    const keys = (pool || Object.keys(UNITS)).filter((k) => deck.filter((x) => x === k).length < CONFIG.DECK_MAX_COPIES);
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

  create() {
    SCREEN.fit(this); // 폰 비율만큼 늘어난 화면에서 기준 화면(720x1280)을 가운데로 (js/screen.js)
    const { WIDTH, HEIGHT } = CONFIG;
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
    this.helpText = this.add.text(WIDTH / 2, hy + 216, '마음에 드는 카드 1장을 누르세요 (같은 카드는 2장까지)', {
      fontFamily: CONFIG.FONT, fontSize: '24px', color: '#9fb4ff',
    }).setOrigin(0.5);

    // 내 덱 칸 (아래)
    this.add.text(WIDTH / 2, dy + 800, '내 덱', {
      fontFamily: CONFIG.FONT, fontSize: '28px', fontStyle: 'bold', color: '#c9cfe8',
    }).setOrigin(0.5);
    this.slotX = (i) => 105 + i * 170;
    this.slotY = dy + 930;
    this.slotW = 130;
    const sg = this.add.graphics();
    for (let i = 0; i < CONFIG.DRAFT_ROUNDS; i++) {
      sg.lineStyle(4, 0x3b4270, 1);
      sg.fillStyle(0x1b2040, 1);
      const h = this.slotW * 1.37;
      sg.fillRoundedRect(this.slotX(i) - this.slotW / 2, this.slotY - h / 2, this.slotW, h, 14);
      sg.strokeRoundedRect(this.slotX(i) - this.slotW / 2, this.slotY - h / 2, this.slotW, h, 14);
      this.add.text(this.slotX(i), this.slotY, String(i + 1), {
        fontFamily: CONFIG.FONT, fontSize: '40px', fontStyle: 'bold', color: '#3b4270',
      }).setOrigin(0.5);
    }

    this.deck = [];
    this.enemyDeck = [];
    this.offerCards = [];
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

  nextRound() {
    const r = this.deck.length;
    if (r >= CONFIG.DRAFT_ROUNDS) {
      this.showDecks();
      return;
    }
    this.roundText.setText(`${r + 1} / ${CONFIG.DRAFT_ROUNDS} 라운드`);
    const pool = this.cardPool();
    this.offer = DraftScene.offer(this.deck, pool);
    // 컴퓨터도 같은 라운드에 자기 카드를 고른다 (보이지 않게, 같은 풀에서)
    this.enemyDeck.push(EnemyAI.draftPick(DraftScene.offer(this.enemyDeck, pool), this.enemyDeck, this.levelKey));

    // 연 카드가 3장뿐이면 같은 카드를 2장 고른 뒤에는 2장만 나온다 → 가운데로 모아 보여 준다
    const xs = this.offer.length >= 3 ? [125, 360, 595] : this.offer.length === 2 ? [242, 478] : [360];
    this.offerCards = this.offer.map((key, i) => {
      const card = createCardView(this, xs[i], 500, key, 200, true);
      card.frame.setInteractive({ useHandCursor: true });
      card.frame.on('pointerup', () => this.pick(i));
      card.setScale(0.2).setAlpha(0);
      this.tweens.add({ targets: card, scale: 1, alpha: 1, duration: 260, delay: i * 70, ease: 'Back.easeOut' });
      return card;
    });
  }

  // i 번째 카드를 고른다. instant = 연출 없이 바로 (테스트 도우미용)
  pick(i, instant = false) {
    if (this.busy || !this.offer || i < 0 || i >= this.offer.length) return;
    const key = this.offer[i];
    const slot = this.deck.length;
    if (!instant) { SOUND.play(this, 'card_pick'); HAPTIC.buzz('pick'); }
    this.deck.push(key);
    const chosen = this.offerCards[i];
    const others = this.offerCards.filter((_, j) => j !== i);
    this.offerCards = [];
    this.offer = null;

    const placeInSlot = () => {
      chosen.destroy();
      const mini = createCardView(this, this.slotX(slot), this.slotY, key, this.slotW);
      if (!instant) {
        mini.setScale(1.25);
        this.tweens.add({ targets: mini, scale: 1, duration: 180, ease: 'Back.easeOut' });
      }
    };

    if (instant) {
      others.forEach((c) => c.destroy());
      placeInSlot();
      this.nextRound();
      return;
    }
    this.busy = true;
    others.forEach((c) => this.tweens.add({ targets: c, alpha: 0, scale: 0.8, duration: 180, onComplete: () => c.destroy() }));
    this.tweens.add({
      targets: chosen,
      x: this.slotX(slot),
      y: this.slotY,
      scale: this.slotW / 200,
      duration: 320,
      ease: 'Cubic.easeInOut',
      onComplete: () => {
        placeInSlot();
        this.busy = false;
        this.nextRound();
      },
    });
  }

  // 다 골랐으면: 컴퓨터 덱을 공개하고 전투 시작 버튼
  showDecks() {
    const { WIDTH } = CONFIG;
    this.roundText.setText('덱 완성!');
    SOUND.play(this, 'deck_reveal');
    this.helpText.setText(`상대(컴퓨터 · ${CONFIG.AI.LEVELS[this.levelKey].label})의 덱이에요. 작전을 세워 보세요`);
    this.add.text(WIDTH / 2, 300, '컴퓨터 덱', {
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
    this.startBtn = createButton(this, WIDTH / 2, Math.min(SCREEN.SAFE_BOTTOM - 150, this.slotY + 200 + Math.round(Math.max(0, SCREEN.EXTRA) * 0.1)), 380, 110, '전투 시작!', () => this.startBattle());
  }

  startBattle() {
    const solo = this.solo || {};
    goScene(this, 'Battle', { deck: this.deck.slice(), enemyDeck: this.enemyDeck.slice(), levelKey: this.levelKey, practice: !!solo.practice, ranked: !!solo.ranked });
  }
}
