// 컴퓨터 AI. 난이도별 숫자는 config.js 의 CONFIG.AI.LEVELS 에 있다.
//   쉬움: 에너지가 모이면 거의 무작위로 내고, 가끔 다가오는 내 유닛 앞에 맞대응한다.
//   보통: 상성이 좋은 카드로 맞대응하고, 거인 뒤에 원거리 유닛을 붙여 밀고, 일부러 합체도 노린다.
// 컴퓨터도 플레이어와 똑같은 규칙(에너지, 놓을 수 있는 구역, 합체)을 따른다.
// team 을 'player' 로 주면 아래쪽 편에서도 싸울 수 있다 (밸런스 확인용 컴퓨터끼리 대전).
class EnemyAI {
  constructor(scene, deck, levelKey = SETTINGS.level(), team = 'enemy') {
    this.scene = scene;
    this.deck = deck;
    this.team = team;
    this.foe = team === 'enemy' ? 'player' : 'enemy';
    this.zone = team === 'enemy' ? CONFIG.LAYOUT.ENEMY_ZONE : CONFIG.LAYOUT.PLAYER_ZONE;
    this.back = team === 'enemy' ? -1 : 1;   // 내 탑 쪽(뒤) 방향: 위쪽 편은 -y, 아래쪽 편은 +y
    this.level = CONFIG.AI.LEVELS[levelKey];
    this.energy = CONFIG.ENERGY_START;
    this.thinkTimer = 1.5;
    this.waitTimer = 2.0;
    this.followUp = null;    // 거인 뒤에 붙일 유닛 예약
    this.pickNext();
  }

  // ---------- 카드 고르기 (덱 만들기) ----------
  // 라운드마다 보여 준 카드(offer) 중 하나를 고른다.
  static draftPick(offer, deck, levelKey) {
    const level = CONFIG.AI.LEVELS[levelKey] || CONFIG.AI.LEVELS[CONFIG.AI.DEFAULT_LEVEL];
    if (!level.SMART_DRAFT) return Phaser.Utils.Array.GetRandom(offer);
    const has = (fn) => deck.some((k) => fn(UNITS[k]));
    const hitsAir = (d) => d.hitsAir !== undefined ? d.hitsAir : !!d.projectile;
    const score = (k) => {
      const d = UNITS[k];
      let s = Math.random() * 0.8;
      if (!has(hitsAir) && hitsAir(d)) s += 2;                                       // 하늘을 때릴 카드 하나는 꼭
      if (!has((u) => u.targets === 'tower' || u.flying) && (d.targets === 'tower' || d.flying)) s += 1.5; // 탑을 부술 카드
      if (!has((u) => u.cost <= 3) && d.cost <= 3) s += 1;                           // 싼 카드도 하나
      s -= deck.filter((x) => x === k).length * 1.2;                                 // 같은 카드는 덜
      return s;
    };
    return offer.reduce((a, b) => (score(b) > score(a) ? b : a));
  }

  // 라운드 방식 그대로 컴퓨터 덱을 만든다 (DraftScene.offer 와 같은 규칙). pool = 나올 수 있는 카드 (없으면 전부)
  static buildDeck(levelKey, pool = null) {
    const deck = [];
    for (let r = 0; r < CONFIG.DRAFT_ROUNDS; r++) deck.push(EnemyAI.draftPick(DraftScene.offer(deck, pool), deck, levelKey));
    return deck;
  }

  // ---------- 전투 ----------
  pickNext() {
    this.nextKey = Phaser.Utils.Array.GetRandom(this.deck);
    this.reserve = Phaser.Math.Between(0, 2); // 가끔 에너지를 조금 더 모았다가 낸다
    if (this.level.PUSH && UNITS[this.nextKey].targets === 'tower') this.reserve = 3; // 거인은 뒤에 붙일 에너지까지 모은다
  }

  update(dt) {
    this.energy = Math.min(CONFIG.ENERGY_MAX, this.energy + CONFIG.ENERGY_PER_SECOND * this.scene.energyRate() * dt);
    this.waitTimer -= dt;
    this.thinkTimer -= dt;
    if (this.followUp) this.followUp.delay -= dt;
    if (this.thinkTimer > 0) return;
    this.thinkTimer = CONFIG.AI.THINK_INTERVAL;

    // 거인 뒤에 붙이기 (보통)
    if (this.followUp && this.followUp.delay <= 0) {
      const f = this.followUp;
      this.followUp = null;
      if (f.anchor.alive && this.energy >= UNITS[f.key].cost) {
        this.play(f.key, f.anchor.x + Phaser.Math.Between(-40, 40), f.anchor.y + this.back * 70);
        return;
      }
    }
    if (this.waitTimer > 0) return;

    const plan = this.decide();
    if (!plan) return;
    const u = this.play(plan.key, plan.x, plan.y);
    if (!u) return;
    this.waitTimer = this.level.MIN_GAP + Math.random() * this.level.EXTRA_GAP;
    if (plan.fromQueue) this.pickNext();

    // 거인을 냈으면 원거리 유닛을 뒤에 붙일 예약
    if (this.level.PUSH && UNITS[plan.key].targets === 'tower') {
      const support = this.deck.find((k) => UNITS[k].projectile);
      if (support) this.followUp = { key: support, anchor: u, delay: 1.4 };
    }
  }

  play(key, x, y) {
    const z = this.zone;
    const m = 30;
    x = Phaser.Math.Clamp(x, z.x + m, z.x + z.w - m);
    y = Phaser.Math.Clamp(y, z.y + m, z.y + z.h - m);
    const u = this.scene.spawnUnit(key, this.team, x, y);
    if (u) this.energy -= UNITS[key].cost;
    return u;
  }

  // 이번에 낼 카드와 자리
  decide() {
    const z = this.zone;
    const lv = this.level;
    const R = CONFIG.LAYOUT.RIVER_Y;
    const affordable = (k) => this.energy >= UNITS[k].cost;

    // 1) 다가오는 상대 유닛에 맞대응 (강을 넘어 내 쪽으로 200 이내)
    const threats = this.scene.units.filter((u) => u.alive && u.team === this.foe &&
      (this.team === 'enemy' ? u.y < R + 200 : u.y > R - 200));
    if (threats.length && Math.random() < lv.REACT_CHANCE) {
      // 내 탑에 가장 가까운 위협
      const t = threats.reduce((a, b) => ((a.y - b.y) * this.back > 0 ? a : b));
      let key = this.nextKey;
      if (Math.random() < lv.COUNTER_CHANCE) {
        const counters = this.deck.filter((k) => (UNITS[k].goodVs || []).includes(t.key) && affordable(k));
        if (counters.length) key = Phaser.Utils.Array.GetRandom(counters);
      }
      if (affordable(key)) {
        const back = UNITS[key].projectile ? 230 : 150; // 원거리는 조금 뒤에서
        return { key, x: t.x + Phaser.Math.Between(-60, 60), y: t.y + this.back * back, fromQueue: key === this.nextKey };
      }
    }

    // 2) 일부러 합체: 내 진영에 있는 자기 유닛 위에 같은 카드를 겹쳐 낸다
    if (Math.random() < lv.MERGE_CHANCE) {
      const mine = this.scene.units.filter((u) => u.alive && u.team === this.team && this.deck.includes(u.key) &&
        !u.def.noMerge && u.tier < CONFIG.MERGE.MAX_TIER && affordable(u.key) && u.y > z.y && u.y < z.y + z.h);
      if (mine.length) {
        const u = Phaser.Utils.Array.GetRandom(mine);
        return { key: u.key, x: u.x, y: u.y + this.back * u.radius, fromQueue: u.key === this.nextKey };
      }
    }

    // 3) 예정된 카드를 에너지가 모이면 낸다
    const def = UNITS[this.nextKey];
    if (this.energy < Math.min(CONFIG.ENERGY_MAX, def.cost + this.reserve)) return null;
    const margin = 40;
    const backY = this.team === 'enemy' ? z.y + 120 : z.y + z.h - 120;
    if (lv.PUSH && def.targets === 'tower') {
      // 거인은 뒤쪽 가운데 근처에서 출발 (뒤에 붙일 시간을 번다)
      return { key: this.nextKey, x: CONFIG.WIDTH / 2 + Phaser.Math.Between(-120, 120), y: backY, fromQueue: true };
    }
    // 아니면 진영 안 아무 곳 (내 탑 쪽 70% 안에서)
    const y = this.team === 'enemy'
      ? Phaser.Math.Between(z.y + margin, z.y + z.h * 0.7)
      : Phaser.Math.Between(z.y + z.h * 0.3, z.y + z.h - margin);
    return { key: this.nextKey, x: Phaser.Math.Between(z.x + margin, z.x + z.w - margin), y, fromQueue: true };
  }
}
