// 첫 판 길잡이 (RR-15)
//
// 처음 하는 사람의 첫 "전투"(또는 설정 → 길잡이 다시 보기)를 길잡이 판으로 연다:
//   정해진 덱(검사·궁수·거인), 아주 약한 컴퓨터(TutorialAI), 트로피 변화 없음(끝내면 처음 한 번 골드 조금).
//   단계마다 말풍선 + 손가락 그림. 각 단계는 실제로 해야 넘어가고, 그동안 시간은 멈추고 컴퓨터는 기다린다.
//     ① 카드를 끌어 내 진영에 놓기  ② 에너지가 차야 낼 수 있음  ③ 다리 두 개 · 날개 탑을 깨면 본진이 깨어남
//     ④ 같은 유닛 둘이 닿으면 합체  ⑤ 본진 탑을 깨면 승리 (이때부터 시간이 흐르고 컴퓨터가 조금 공격)
//   언제든 "건너뛰기" (길잡이를 끝낸 것으로 저장하고 로비로).
// 길잡이 판의 계산(유닛·탑 숫자)은 보통 판과 같다. 다른 것은 컴퓨터, 정해진 덱, 에너지 2배, 멈춘 시간뿐 (친구 대결과 상관없음).
//
// 첫 주문 말풍선: 덱에 주문이 있는 첫 혼자 하기 판에서 손에 주문이 들어오면 한 번 (spellTip).
const TUTORIAL = (() => {
  const DECK = ['swordsman', 'swordsman', 'swordsman', 'archer', 'archer', 'archer', 'giant', 'giant'];
  const ENEMY_DECK = ['swordsman', 'archer', 'swordsman', 'archer', 'giant', 'swordsman', 'archer', 'giant'];
  const D = 3900; // 말풍선 깊이 (전장·유닛 위, 결과 화면 아래)
  // 손가락으로 끌면 카드 그림이 손가락보다 90 위에 뜬다 (BattleScene.moveDrag). 그래서 손가락 그림은 놓일 자리보다 90 아래를 가리킨다
  const TOUCH_UP = 90;
  const drop = (x, y) => ({ x, y: y + TOUCH_UP });

  // 말풍선 (전장 좌표). 둥근 판 + 제목 + 본문
  function bubble(scene, x, y, title, body, w = 620) {
    const c = scene.add.container(x, y).setDepth(D);
    const g = scene.add.graphics();
    const tTitle = scene.add.text(0, 0, title, {
      fontFamily: CONFIG.FONT, fontSize: '32px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 6,
    }).setOrigin(0.5, 0);
    const tBody = scene.add.text(0, 0, body, {
      fontFamily: CONFIG.FONT, fontSize: '26px', color: '#ffffff', align: 'center', lineSpacing: 6, wordWrap: { width: w - 60 },
    }).setOrigin(0.5, 0);
    c.add([g, tTitle, tBody]);
    c.set = (t, b) => {
      tTitle.setText(t);
      tBody.setText(b);
      const h = (t ? tTitle.height + 8 : 0) + tBody.height + 40;
      tTitle.setY(-h / 2 + 18).setVisible(!!t);
      tBody.setY(t ? tTitle.y + tTitle.height + 6 : -h / 2 + 20);
      g.clear();
      g.fillStyle(0x000000, 0.35);
      g.fillRoundedRect(-w / 2 + 4, -h / 2 + 7, w, h, 24);
      g.fillStyle(0x1d2350, 0.96);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, 24);
      g.lineStyle(4, 0xffd23f, 0.9);
      g.strokeRoundedRect(-w / 2, -h / 2, w, h, 24);
      c.h = h;
    };
    c.set(title, body);
    c.setScale(0.7).setAlpha(0);
    scene.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 220, ease: 'Back.easeOut' });
    return c;
  }

  // 손가락: from → to 를 되풀이해서 미끄러진다 (to 가 없으면 그 자리에서 콕콕)
  function finger(scene) {
    const f = scene.add.text(0, 0, '👆', { fontSize: '64px', padding: { x: 10, y: 10 } }).setOrigin(0.3, 0.1).setDepth(D + 1).setVisible(false);
    f.go = (from, to) => {
      scene.tweens.killTweensOf(f);
      f.setVisible(true).setAlpha(1).setScale(1).setPosition(from.x, from.y);
      if (!to) {
        scene.tweens.add({ targets: f, y: from.y - 18, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        return;
      }
      const loop = () => {
        if (!f.active || !f.visible) return;
        f.setPosition(from.x, from.y).setAlpha(0);
        scene.tweens.add({ targets: f, alpha: 1, duration: 160 });
        scene.tweens.add({ targets: f, x: to.x, y: to.y, delay: 260, duration: 900, ease: 'Sine.easeInOut',
          onComplete: () => scene.tweens.add({ targets: f, alpha: 0, delay: 250, duration: 200, onComplete: loop }) });
      };
      loop();
    };
    f.hide = () => { scene.tweens.killTweensOf(f); f.setVisible(false); };
    return f;
  }

  // 그 자리를 가리키는 깜빡이는 고리 (다리·탑·에너지 칸)
  function marks(scene, points) {
    return points.map(([x, y, r]) => {
      const m = scene.add.circle(x, y, r, 0xffd23f, 0.08).setStrokeStyle(5, 0xffd23f, 0.95).setDepth(D - 1);
      scene.tweens.add({ targets: m, scale: 1.15, alpha: 0.4, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      return m;
    });
  }

  class Guide {
    constructor(scene) {
      this.s = scene;
      this.step = 0;          // 0 = 시작 전, 1~5 = 단계, 6 = 끝
      this.holdTime = true;    // ⑤ 전까지는 남은 시간이 흐르지 않는다
      this.box = null;
      this.hand = finger(scene);
      this.rings = [];
      this.sub = 0;            // 단계 안의 작은 차례
      this.lastId = 0;
      // 건너뛰기 (전장 위 오른쪽)
      this.skipBtn = createButton(scene, 600, 34, 200, 60, '건너뛰기 ▶', () => this.skip(), 0x5a5f8a).setDepth(D + 2);
    }

    // 시작 연출(3·2·1)이 끝나면
    start() {
      if (this.step) return;
      this.go(1);
    }

    clearMarks() {
      this.rings.forEach((r) => { this.s.tweens.killTweensOf(r); r.destroy(); });
      this.rings = [];
    }

    say(title, body, y = 360) {
      if (this.box) this.box.destroy();
      this.box = bubble(this.s, CONFIG.WIDTH / 2, y, title, body);
    }

    cardPos(slot) {
      const c = this.s.cardViews[slot];
      return { x: c.homeX - 10, y: c.homeY - 20 };
    }

    // 손에 이 카드를 넣는다 (그 칸의 카드는 바꾼다)
    ensureHand(slot, key) {
      const cy = this.s.cycle;
      if (cy.hand[slot] === key) return;
      cy.hand[slot] = key;
      this.s.rebuildHand();
    }

    go(n) {
      const s = this.s;
      this.step = n;
      this.sub = 0;
      this.clearMarks();
      this.hand.hide();
      if (n > 1) { SOUND.play(s, 'coin', 0.8); s.toast('잘했어요!', '#7ee2a8', 44); }
      if (n === 1) {
        this.ensureHand(0, 'swordsman');
        s.energy = Math.min(s.energy, 3); // 딱 한 장 낼 만큼 → ②에서 에너지가 차는 것을 보게
        this.say('① 카드 놓기', '아래 카드를 손가락으로 끌어서\n내 진영(강 아래쪽)에 놓아 보세요');
        this.hand.go(this.cardPos(0), drop(360, 760));
        this.goal = () => s.stats.player.spawned >= 1;
      } else if (n === 2) {
        this.ensureHand(1, 'archer'); // 검사끼리 저절로 합체하지 않게 (합체는 ④에서)
        this.say('② 에너지', '카드를 내면 보라색 에너지가 줄어요.\n에너지가 차면 다음 카드를 낼 수 있어요');
        const e = s.energyBar;
        const ey = s.energyFill.y;
        this.rings = marks(s, [[e.x + e.w * 0.3, ey, 46]]);
        this.hand.go({ x: e.x + e.w * 0.3 - 10, y: ey + 10 });
        this.goal = () => s.stats.player.spawned >= 2;
      } else if (n === 3) {
        this.ensureHand(3, 'giant');
        const L = CONFIG.LAYOUT;
        this.say('③ 다리와 탑', '강은 다리 두 개로만 건너요.\n양옆 날개 탑을 먼저 깨면 상대 본진 탑이 깨어나요.\n거인은 탑만 노려요 — 다리 앞에 놓아 보세요', 800);
        this.rings = marks(s, [[L.BRIDGES[0], L.RIVER_Y, 58], [L.BRIDGES[1], L.RIVER_Y, 58],
          [L.TOWERS.enemy[1].x, L.TOWERS.enemy[1].y, 70], [L.TOWERS.enemy[2].x, L.TOWERS.enemy[2].y, 70]]);
        this.hand.go(this.cardPos(3), drop(L.BRIDGES[0], 620));
        this.goal = () => s.brokeBy('player') >= 1;
      } else if (n === 4) {
        this.ensureHand(0, 'swordsman');
        this.ensureHand(1, 'swordsman');
        this.lastId = Unit.nextId || 0;
        this.merges0 = s.stats.player.merges; // 이 단계에서 합체해야 넘어간다
        this.say('④ 합체', '같은 유닛 둘이 닿으면 합체해서 더 세져요!\n검사를 놓고, 그 위에 검사를 하나 더 놓아 보세요');
        this.hand.go(this.cardPos(0), drop(360, 740));
        this.goal = () => s.stats.player.merges > this.merges0;
      } else if (n === 5) {
        this.holdTime = false;
        this.say('⑤ 승리', '상대 본진 탑을 깨면 바로 승리!\n이제 컴퓨터도 조금씩 공격해요');
        s.time.delayedCall(5000, () => { if (this.step === 5 && this.box) { this.box.destroy(); this.box = null; } });
        this.goal = () => false;
      }
    }

    update() {
      const s = this.s;
      if (!this.step || this.step > 5 || s.phase !== 'playing') return;
      // ②: 에너지가 다 차면 "이제 낼 수 있어요"
      if (this.step === 2 && this.sub === 0 && s.energy >= 3) {
        this.sub = 1;
        this.say('② 에너지', '이제 낼 수 있어요!\n카드를 한 장 더 놓아 보세요');
        this.hand.go(this.cardPos(1), drop(250, 760));
      }
      // ③: 날개 탑이 깨지면 본진이 깨어난다는 것을 잠깐 보여 준다
      if (this.step === 3 && this.sub === 0 && this.goal()) {
        this.sub = 1;
        this.clearMarks();
        this.hand.hide();
        this.say('③ 다리와 탑', '날개 탑을 깼어요! 상대 본진 탑이 깨어났어요.\n이제 본진도 공격해요', 360);
        s.time.delayedCall(2600, () => { if (this.step === 3) this.go(4); });
        return;
      }
      // ④: 이번에 놓은 검사는 잠깐 그 자리에 서 있게 (두 번째를 겹쳐 놓기 쉽게)
      if (this.step === 4) {
        for (const u of s.units) {
          if (u.team === 'player' && u.id > this.lastId) { this.lastId = u.id; if (u.key === 'swordsman') u.deployTimer = Math.max(u.deployTimer, 3); }
        }
        const firstDown = s.units.some((u) => u.alive && u.team === 'player' && u.key === 'swordsman' && u.deployTimer > 0.5);
        if (firstDown && this.sub === 0) {
          this.sub = 1;
          const u = s.units.find((x) => x.alive && x.team === 'player' && x.key === 'swordsman' && x.deployTimer > 0.5);
          this.ensureHand(1, 'swordsman');
          this.hand.go(this.cardPos(1), drop(u.x, u.y));
        }
      }
      if (this.step !== 3 && this.goal()) this.go(this.step + 1);
    }

    // 판이 끝남 (결과 화면으로)
    finish() {
      this.step = 6;
      this.clear();
    }

    clear() {
      this.clearMarks();
      this.hand.hide();
      if (this.box) { this.box.destroy(); this.box = null; }
      if (this.skipBtn) { this.skipBtn.destroy(); this.skipBtn = null; }
    }

    skip() {
      const s = this.s;
      if (s.phase === 'ending') return;
      this.finish();
      PROGRESS.finishTutorial(false);
      goScene(s, 'Title', undefined, ['Battle']);
    }
  }

  // 길잡이 판의 컴퓨터: ⑤ 전까지는 아무것도 안 내고, ⑤부터 14초마다 검사 한 장씩만 (아주 약하게).
//   상대 유닛이 이미 있으면 쉰다
  class TutorialAI {
    constructor(scene) {
      this.s = scene;
      this.energy = 0;
      this.t = 6;
      this.n = 0;
    }

    update(dt) {
      const g = this.s.guide;
      if (!g || g.step < 5) return;
      this.t -= dt;
      if (this.t > 0) return;
      this.t = 14;
      if (this.s.units.some((u) => u.alive && u.team === 'enemy')) return;
      const key = 'swordsman';
      const x = CONFIG.LAYOUT.BRIDGES[this.n % 2];
      this.n += 1;
      this.s.spawnUnit(key, 'enemy', x, 300);
    }
  }

  // 로비 → 길잡이 판
  function start(scene) {
    goScene(scene, 'Battle', { tutorial: true, deck: DECK.slice(), enemyDeck: ENEMY_DECK.slice(), levelKey: 'easy', practice: true });
  }

  // 첫 주문 말풍선: 덱에 주문이 있는 혼자 하기 판에서, 손에 주문이 처음 들어오면 한 번 (4.5초 또는 주문을 끌면 닫힘)
  function spellTip(scene) {
    if (scene.mode !== 'solo' || scene.tutorial || SETTINGS.get('spellTip', false)) return;
    if (!scene.deck.some((k) => isSpell(k))) return;
    const check = scene.time.addEvent({ delay: 400, loop: true, callback: () => {
      if (scene.phase !== 'playing') return;
      const slot = scene.cycle.hand.findIndex((k) => isSpell(k));
      if (slot < 0) return;
      check.remove();
      SETTINGS.set('spellTip', true);
      const c = scene.cardViews[slot];
      const box = bubble(scene, CONFIG.WIDTH / 2, 700, '주문 카드', "보라색 '주문' 카드는 전장 어디든 놓을 수 있어요\n(강 건너 상대 진영도!)", 600);
      const f = finger(scene);
      f.go({ x: c.homeX - 10, y: c.homeY - 20 }, drop(360, 330));
      const close = () => { if (box.active) box.destroy(); if (f.active) { f.hide(); f.destroy(); } };
      scene.time.delayedCall(4500, close);
      scene.input.once('pointerdown', () => scene.time.delayedCall(300, close));
    } });
  }

  return { DECK, ENEMY_DECK, Guide, TutorialAI, start, spellTip, bubble };
})();
