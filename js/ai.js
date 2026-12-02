// 컴퓨터 AI. 난이도별 숫자는 config.js 의 CONFIG.AI.LEVELS 에 있다.
//   쉬움: 에너지가 모이면 거의 무작위로 내고, 가끔 다가오는 내 유닛 앞에 맞대응한다.
//   보통: 상성이 좋은 카드로 맞대응하고, 거인 뒤에 원거리 유닛을 붙여 밀고, 일부러 합체도 노린다.
// 컴퓨터도 플레이어와 똑같은 규칙(에너지, 놓을 수 있는 구역, 합체)을 따른다.
// 주문 카드(RR-14): 떼 유닛·뭉친 유닛·원거리 유닛을 노리고, 한 방이면 깨지는 탑을 마무리할 때 쓴다 (spellPlan).
//   손에 주문이 없으면 난수를 하나도 더 쓰지 않는다 → 주문 없는 판은 예전과 같은 결과.
// team 을 'player' 로 주면 아래쪽 편에서도 싸울 수 있다 (밸런스 확인용 컴퓨터끼리 대전).
// 카드 순환: 덱 8장을 섞어 손 4장 + 기다리는 줄 4장. 낸 카드는 줄 맨 뒤로, 줄 맨 앞("다음")이 빈 칸에 들어온다.
// 플레이어·컴퓨터·자동 대전 봇이 모두 같은 규칙을 쓴다 (섞을 때 Math.random → 고정 씨앗이면 같은 순서)
class CardCycle {
  constructor(deck, size = CONFIG.HAND_SIZE) {
    const order = Phaser.Utils.Array.Shuffle(deck.slice());
    this.hand = order.slice(0, size);
    this.queue = order.slice(size);
  }

  get next() { return this.queue.length ? this.queue[0] : null; }

  slotOf(key) { return this.hand.indexOf(key); }

  // slot 의 카드를 냈다: 줄 맨 뒤로 보내고 다음 카드를 그 칸에. 낸 카드 키를 돌려준다
  play(slot) {
    const k = this.hand[slot];
    if (k === undefined) return null;
    if (this.queue.length) {
      this.hand[slot] = this.queue.shift();
      this.queue.push(k);
    }
    return k;
  }

  snapshot() { return { hand: this.hand.slice(), queue: this.queue.slice() }; }

  restore(st) { this.hand = st.hand.slice(); this.queue = st.queue.slice(); }
}

// 덱에 같은 카드를 몇 장까지: 보통 2장, 나올 수 있는 카드가 적어 8장을 못 채우면 채울 수 있을 만큼 (3장이면 3장까지)
function deckMaxCopies(pool) {
  const n = (pool || Object.keys(UNITS).filter((k) => !UNITS[k].token)).length;
  return Math.max(CONFIG.DECK_MAX_COPIES, Math.ceil(CONFIG.DECK_SIZE / Math.max(1, n)));
}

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
    this.cycle = new CardCycle(deck); // 컴퓨터도 손 4장 + 다음 카드 (플레이어와 같은 규칙)
    this.pickNext();
  }

  get hand() { return this.cycle.hand; }

  // ---------- 카드 고르기 (덱 만들기) ----------
  // 라운드마다 보여 준 카드(offer) 중 하나를 고른다.
  static draftPick(offer, deck, levelKey) {
    const level = CONFIG.AI.LEVELS[levelKey] || CONFIG.AI.LEVELS[CONFIG.AI.DEFAULT_LEVEL];
    if (!level.SMART_DRAFT) return Phaser.Utils.Array.GetRandom(offer);
    const has = (fn) => deck.some((k) => fn(UNITS[k]));
    const hitsAir = (d) => d.spell ? !!d.spell.air : d.hitsAir !== undefined ? d.hitsAir : !!d.projectile;
    const score = (k) => {
      const d = UNITS[k];
      let s = Math.random() * 0.8;
      if (d.spell) s -= deck.filter((x) => UNITS[x].spell).length * 0.9;          // 주문은 덱에 한두 장만
      if (!has(hitsAir) && hitsAir(d)) s += 2;                                       // 하늘을 때릴 카드 하나는 꼭
      if (!has((u) => u.targets === 'tower' || u.flying) && (d.targets === 'tower' || d.flying)) s += 1.5; // 탑을 부술 카드
      if (!has((u) => u.cost <= 3) && d.cost <= 3) s += 1;                           // 싼 카드도 하나
      s -= deck.filter((x) => x === k).length * 1.2;                                 // 같은 카드는 덜
      return s;
    };
    return offer.reduce((a, b) => (score(b) > score(a) ? b : a));
  }

  // 한 라운드: 보여 준 카드(offer) 중 DRAFT_PICKS 장을 차례로 고른다 (덱에 다 찬 카드는 못 고름)
  static draftRound(deck, pool, levelKey) {
    const offer = DraftScene.offer(deck, pool);
    const max = deckMaxCopies(pool);
    for (let p = 0; p < CONFIG.DRAFT_PICKS; p++) {
      const ok = offer.filter((k) => deck.filter((x) => x === k).length < max);
      if (!ok.length) break;
      const k = EnemyAI.draftPick(ok, deck, levelKey);
      deck.push(k);
      offer.splice(offer.indexOf(k), 1);
    }
    return deck;
  }

  // 라운드 방식 그대로 컴퓨터 덱 8장을 만든다 (DraftScene 과 같은 규칙). pool = 나올 수 있는 카드 (없으면 전부)
  static buildDeck(levelKey, pool = null) {
    const deck = [];
    for (let r = 0; r < CONFIG.DRAFT_ROUNDS && deck.length < CONFIG.DECK_SIZE; r++) EnemyAI.draftRound(deck, pool, levelKey);
    while (deck.length < CONFIG.DECK_SIZE) EnemyAI.draftRound(deck, pool, levelKey); // 혹시 모자라면 (카드가 아주 적을 때)
    return deck;
  }

  // ---------- 전투 ----------
  pickNext() {
    this.nextKey = Phaser.Utils.Array.GetRandom(this.hand);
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
      if (f.anchor.alive && this.hand.includes(f.key) && this.energy >= UNITS[f.key].cost) {
        if (f.spell) this.play(f.key, f.anchor.x, f.anchor.y); // 회오리로 모은 자리에 주문
        else this.play(f.key, f.anchor.x + Phaser.Math.Between(-40, 40), f.anchor.y + this.back * 70);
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

    // 회오리를 썼으면: 손에 화살비·불덩이가 있으면 1초 뒤 같은 자리에 이어서 (뭉친 적에게, 보통 이상)
    const ps = UNITS[plan.key].spell;
    if (ps && ps.kind === 'whirl' && this.level.PUSH) {
      const combo = this.hand.find((k) => UNITS[k].spell && UNITS[k].spell.kind !== 'whirl');
      if (combo) this.followUp = { key: combo, anchor: { alive: true, x: plan.x, y: plan.y }, delay: 1.0, spell: true };
    }
    // 거인을 냈으면 원거리 유닛을 뒤에 붙일 예약
    if (this.level.PUSH && UNITS[plan.key].targets === 'tower') {
      const support = this.hand.find((k) => UNITS[k].projectile);
      if (support) this.followUp = { key: support, anchor: u, delay: 1.4 };
    }
  }

  play(key, x, y) {
    const z = this.zone;
    const m = 30;
    if (UNITS[key].spell) {
      // 주문: 전장 어디든 (강 건너 포함)
      const L = CONFIG.LAYOUT;
      x = Phaser.Math.Clamp(x, 10, CONFIG.WIDTH - 10);
      y = Phaser.Math.Clamp(y, L.ARENA_TOP + 10, L.ARENA_BOTTOM - 10);
    } else {
      x = Phaser.Math.Clamp(x, z.x + m, z.x + z.w - m);
      y = Phaser.Math.Clamp(y, z.y + m, z.y + z.h - m);
    }
    const u = this.scene.playCard(key, this.team, x, y);
    if (u) {
      this.energy -= UNITS[key].cost;
      const slot = this.cycle.slotOf(key);
      if (slot >= 0) this.cycle.play(slot);
      if (!this.hand.includes(this.nextKey)) this.pickNext(); // 예정 카드가 손에서 빠졌으면 다시 고름
    }
    return u;
  }

  // 공격할 길 (0 = 왼쪽 다리, 1 = 오른쪽 다리): 상대 날개 탑이 약한 길(깨졌으면 그 길로 본진을 노림).
  //   LANE_SMART 확률로 판단, 아니면 무작위. 에너지가 넉넉하면(9 이상) 보통 난이도는 반대 길로 나눠 내기도 한다.
  chooseLane() {
    const foe = this.scene.towers[this.foe];
    // 상대 탑의 화면 왼쪽 날개(idx 1)·오른쪽 날개(idx 2)
    const hp = [foe[1].alive ? foe[1].hp : 0, foe[2].alive ? foe[2].hp : 0];
    if (Math.random() >= this.level.LANE_SMART) return Math.random() < 0.5 ? 0 : 1;
    let lane = hp[0] < hp[1] ? 0 : hp[1] < hp[0] ? 1 : (Math.random() < 0.5 ? 0 : 1);
    if (this.level.PUSH && this.energy >= 9 && this.lastLane !== undefined && Math.random() < 0.35) lane = 1 - this.lastLane;
    return lane;
  }

  laneX(lane) {
    return CONFIG.LAYOUT.BRIDGES[lane];
  }

  // 주문을 쓸 곳 고르기. onlyKey 가 있으면 그 주문만. 쓸 만하면 { key, x, y, fromQueue }, 아니면 null
  //   값 = 맞힐 적 유닛의 에너지 값 × 깎을 체력 비율 (+ 탑 피해). 값 ÷ 주문 에너지 ≥ minValue 일 때 쓴다.
  //   화살비는 떼(정찰대 등)와 약한 원거리, 불덩이는 뭉친 적·원거리, 회오리는 내 탑 쪽으로 밀고 오는 땅 유닛 무리.
  spellPlan(onlyKey, minValue) {
    const lv = this.level;
    if (Math.random() >= lv.SPELL_SMART) return null;
    const keys = [...new Set(this.hand.filter((k) => UNITS[k].spell && this.energy >= UNITS[k].cost && (!onlyKey || k === onlyKey)))];
    if (!keys.length) return null;
    const foeUnits = this.scene.units.filter((u) => u.alive && u.team === this.foe);
    const towers = this.scene.towers[this.foe].filter((t) => t.alive);
    const R = CONFIG.LAYOUT.RIVER_Y;
    let best = null;
    for (const key of keys) {
      const def = UNITS[key];
      const S = def.spell;
      const dmg = spellDamage(def, this.scene.levelOf(this.team, key));
      const lead = S.kind === 'meteor' ? S.delay : S.kind === 'arrows' ? S.time * 0.5 : 0.3; // 맞기까지 걸어갈 시간
      const cands = foeUnits.filter((u) => S.air || !u.flying).map((u) => ({ x: u.x, y: u.y + this.back * Math.min(45, u.moveSpeed * lead), tower: null }));
      if (S.towerPct > 0) towers.forEach((t) => cands.push({ x: t.x, y: t.y, tower: t }));
      for (const c of cands) {
        let value = 0;
        let n = 0;
        let tank = false;
        for (const u of foeUnits) {
          if (u.flying && !S.air) continue;
          const d = Math.hypot(u.x - c.x, u.y - c.y) - u.radius;
          if (d > S.radius * 0.85) continue;
          const ud = u.def;
          const worth = (ud.cost || 1) / (ud.count || 1) * Math.pow(CONFIG.MERGE.POWER, u.tier - 1);
          n++;
          if (S.kind === 'whirl') {
            // 회오리: 내 진영으로 넘어온 땅 유닛 무리를 내 탑 앞에 멈춰 세우는 값 (강 건너 적은 거의 0)
            //   큰 유닛(탑만 치는 거인 등)이 내 탑 가까이 오면 더 (탑이 멈춘 동안 계속 쏜다)
            const mine = this.team === 'enemy' ? u.y < R : u.y > R;
            const nearTower = this.scene.towers[this.team].some((t) => t.alive && Math.hypot(t.x - u.x, t.y - u.y) < t.stats.RANGE + 60);
            const big = ud.targets === 'tower' || ud.hp >= 800;
            if (big && nearTower) tank = true;
            value += worth * (mine ? (nearTower ? (big ? 1.4 : 0.9) : 0.6) : 0.1);
          } else {
            value += worth * Math.min(1, dmg / Math.max(1, u.hp + (u.shieldHp || 0)));
          }
        }
        if (S.kind === 'whirl' && n < 2 && !tank) value *= 0.6; // 작은 유닛 한 마리 멈추기는 조금 아깝다 (내 탑에 붙은 큰 유닛은 예외)
        if (S.towerPct > 0) {
          // 끝무렵(남은 30초·연장전)에 깬 탑 수가 같거나 지고 있으면 탑 피해를 더 쳐준다 (탑을 마무리해서 이기려고)
          const sc = this.scene;
          const late = (sc.overtime || sc.timeLeft <= CONFIG.DOUBLE_ENERGY_AT) && sc.brokeBy(this.team) <= sc.brokeBy(this.foe);
          for (const t of towers) {
            const d = Math.hypot(t.x - c.x, t.y - c.y) - t.radius;
            if (d > S.radius) continue;
            const td = dmg * S.towerPct;
            value += td / (late ? 15 : 120);
            if (t.hp <= td) value += 8;                 // 한 방이면 깨지는 탑 (마무리)
            else if (late && t.hp <= td * 2) value += 3; // 두 방이면 깨지는 탑 (끝무렵)
          }
          if (late && c.tower) value *= 1.4;            // 끝무렵에는 탑을 노리는 쪽을 더 쳐준다
        }
        const score = value / def.cost;
        if (score >= minValue && (!best || score > best.score)) best = { key, x: c.x, y: c.y, score };
      }
    }
    if (!best) return null;
    if (lv.SPELL_MISS) {
      // 쉬움: 조준이 조금 빗나간다
      best.x += Phaser.Math.Between(-lv.SPELL_MISS, lv.SPELL_MISS);
      best.y += Phaser.Math.Between(-lv.SPELL_MISS, lv.SPELL_MISS);
    }
    return { key: best.key, x: best.x, y: best.y, fromQueue: best.key === this.nextKey };
  }

  // 이번에 낼 카드와 자리
  decide() {
    const z = this.zone;
    const lv = this.level;
    const R = CONFIG.LAYOUT.RIVER_Y;
    const affordable = (k) => this.energy >= UNITS[k].cost;

    // 0) 주문 (손에 낼 수 있는 주문이 있을 때만 생각한다)
    if (this.hand.some((k) => UNITS[k].spell && affordable(k))) {
      const sp = this.spellPlan(null, lv.SPELL_VALUE);
      if (sp) return sp;
    }

    // 1) 다가오는 상대 유닛에 맞대응 (내 쪽 강가 너머 150 안까지 온 적): 그 적이 오는 길 앞에
    const threats = this.scene.units.filter((u) => u.alive && u.team === this.foe &&
      (this.team === 'enemy' ? u.y < R + 150 : u.y > R - 150));
    if (threats.length && Math.random() < lv.REACT_CHANCE) {
      // 내 탑에 가장 가까운 위협
      const t = threats.reduce((a, b) => ((a.y - b.y) * this.back > 0 ? a : b));
      let key = this.nextKey;
      if (Math.random() < lv.COUNTER_CHANCE) {
        // 주문은 여기서 고르지 않는다 (주문은 맞힐 값을 따지는 spellPlan 에서만)
        const counters = this.hand.filter((k) => !UNITS[k].spell && (UNITS[k].goodVs || []).includes(t.key) && affordable(k));
        if (counters.length) key = Phaser.Utils.Array.GetRandom(counters);
      }
      if (affordable(key) && UNITS[key].spell) {
        // 예정 카드가 주문이면 맞대응도 값을 따져서 (쓸 곳이 없으면 이번엔 넘어간다)
        const sp = this.spellPlan(key, lv.SPELL_VALUE * 0.85);
        if (sp) return sp;
        key = null;
      }
      if (key && affordable(key)) {
        const back = UNITS[key].projectile ? 200 : 120; // 원거리는 조금 뒤에서
        // 아직 강 건너에 있는 적이면 그 적이 건너올 다리 앞에
        const crossing = this.team === 'enemy' ? t.y > R : t.y < R;
        const lane = Math.abs(t.x - this.laneX(0)) < Math.abs(t.x - this.laneX(1)) ? 0 : 1;
        const x = crossing ? this.laneX(lane) + Phaser.Math.Between(-40, 40) : t.x + Phaser.Math.Between(-50, 50);
        const y = crossing ? R + this.back * (CONFIG.LAYOUT.RIVER_HALF + back) : t.y + this.back * back;
        return { key, x, y, fromQueue: key === this.nextKey };
      }
    }

    // 2) 일부러 합체: 내 진영에 있는 자기 유닛 위에 같은 카드를 겹쳐 낸다
    if (Math.random() < lv.MERGE_CHANCE) {
      const mine = this.scene.units.filter((u) => u.alive && u.team === this.team && this.hand.includes(u.key) &&
        !u.def.noMerge && u.tier < CONFIG.MERGE.MAX_TIER && affordable(u.key) && u.y > z.y && u.y < z.y + z.h);
      if (mine.length) {
        const u = Phaser.Utils.Array.GetRandom(mine);
        return { key: u.key, x: u.x, y: u.y + this.back * u.radius, fromQueue: u.key === this.nextKey };
      }
    }

    // 3) 예정된 카드를 에너지가 모이면 고른 길에 낸다
    const def = UNITS[this.nextKey];
    if (def.spell) {
      // 예정 카드가 주문: 쓸 만한 곳이 있을 때만 (기준을 조금 낮춰서). 한동안 없으면 다른 카드로 바꾼다
      if (this.energy < def.cost) return null;
      // 오래 쥐고 있을수록 기준을 낮춘다 (손 4칸 중 한 칸을 막고 있지 않게)
      const sp = this.spellPlan(this.nextKey, lv.SPELL_VALUE * Math.max(0.3, 0.85 - 0.12 * (this.spellWait || 0)));
      if (sp) { this.spellWait = 0; return sp; }
      this.spellWait = (this.spellWait || 0) + 1;
      if (this.spellWait % 4 === 0) {
        const units = this.hand.filter((k) => !UNITS[k].spell);
        if (units.length) this.nextKey = Phaser.Utils.Array.GetRandom(units);
      }
      return null;
    }
    if (this.energy < Math.min(CONFIG.ENERGY_MAX, def.cost + this.reserve)) return null;
    const lane = this.chooseLane();
    this.lastLane = lane;
    const lx = this.laneX(lane);
    // 내 진영 깊이: 0 = 강가, 1 = 맨 뒤
    const depthY = (f) => (this.team === 'enemy' ? z.y + z.h * (1 - f) : z.y + z.h * f);
    if (lv.PUSH && def.targets === 'tower') {
      // 거인은 그 길의 뒤쪽에서 출발 (뒤에 붙일 시간을 번다)
      return { key: this.nextKey, x: lx + Phaser.Math.Between(-50, 50), y: depthY(0.72), fromQueue: true };
    }
    // 원거리는 조금 뒤, 근접은 앞쪽 (그 길 둘레)
    const f = def.projectile ? Phaser.Math.FloatBetween(0.4, 0.7) : Phaser.Math.FloatBetween(0.15, 0.5);
    return { key: this.nextKey, x: lx + Phaser.Math.Between(-70, 70), y: depthY(f), fromQueue: true };
  }
}
