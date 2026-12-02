// 자동 대전 도구 (브라우저 안에서 돌아가는 부분). tools/sim/run.mjs 가 헤드리스 크롬에 넣어 실행한다.
//
// 화면 갱신 없이 전투를 0.05초씩 직접 진행한다(BattleScene.update 를 한 번에 몰아서 부름).
// 그래서 2분짜리 한 판이 수십 밀리초에 끝나고, 그동안 Phaser 의 트윈·타이머는 움직이지 않는다.
//
// 고정 씨앗: 한 판을 진행하는 동안 Math.random 을 씨앗이 정해진 난수(mulberry32)로 바꿔 둔다.
// 같은 씨앗이면 같은 판이 나와야 한다 → 코드를 고친 뒤에도 결과가 똑같으면 "전투 계산이 안 바뀌었다"는 증거.
// ※ 그래서 연출 코드(유닛 동작·효과)에 새로 Math.random 을 쓰면 안 된다. 난수 순서가 밀려 결과가 달라진다.
//   (지금 있는 피해 숫자 흔들림·불꽃 튀김의 Math.random 은 기준 결과에 이미 들어 있으니 지우지도 말 것)
(() => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const KEYS = Object.keys(UNITS);
  const realRandom = Math.random;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 결과를 짧게 요약한 지문 (끝났을 때 남은 유닛의 종류·편·단계·위치·체력)
  function fnv(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  // 초보 흉내 봇: 에너지가 되면 무작위 카드를 무작위 자리에 낸다 (1~3초 머뭇거림)
  class NaiveBot {
    constructor(scene, deck, team) {
      this.s = scene; this.deck = deck; this.team = team;
      this.energy = CONFIG.ENERGY_START; this.wait = 2;
      this.cycle = new CardCycle(deck);   // 손 4장 + 다음 카드 (플레이어와 같은 규칙)
      this.next = Phaser.Utils.Array.GetRandom(this.cycle.hand);
    }
    update(dt) {
      this.energy = Math.min(CONFIG.ENERGY_MAX, this.energy + CONFIG.ENERGY_PER_SECOND * this.s.energyRate() * dt);
      this.wait -= dt;
      if (this.wait > 0 || this.energy < UNITS[this.next].cost) return;
      if (UNITS[this.next].spell) {
        // 주문 (RR-14): 아무 적 유닛 자리에 (없으면 아무 상대 탑에) — 초보처럼 무작위로
        const foe = this.team === 'player' ? 'enemy' : 'player';
        const us = this.s.units.filter((u) => u.alive && u.team === foe);
        const tg = us.length ? Phaser.Utils.Array.GetRandom(us) : Phaser.Utils.Array.GetRandom(this.s.towers[foe].filter((t) => t.alive));
        if (tg && this.s.castSpell(this.next, this.team, tg.x, tg.y)) {
          this.energy -= UNITS[this.next].cost;
          this.cycle.play(this.cycle.slotOf(this.next));
          this.next = Phaser.Utils.Array.GetRandom(this.cycle.hand);
          this.wait = 1 + Math.random() * 2;
        }
        return;
      }
      const z = this.team === 'player' ? CONFIG.LAYOUT.PLAYER_ZONE : CONFIG.LAYOUT.ENEMY_ZONE;
      const x = Phaser.Math.Between(z.x + 40, z.x + z.w - 40);
      const y = Phaser.Math.Between(z.y + 40, z.y + z.h - 40);
      if (this.s.spawnUnit(this.next, this.team, x, y)) {
        this.energy -= UNITS[this.next].cost;
        this.cycle.play(this.cycle.slotOf(this.next));
        this.next = Phaser.Utils.Array.GetRandom(this.cycle.hand);
        this.wait = 1 + Math.random() * 2;
      }
    }
  }

  // 카드 고르기 화면과 같은 규칙으로 덱 8장: 라운드마다 4장 중 2장을 무작위로
  function randomDeck() {
    const d = [];
    const pool = SIM.pool || null; // --pool 로 나올 카드를 줄일 수 있다 (예: 예전 6장만으로 기준 비교)
    const max = deckMaxCopies(pool);
    while (d.length < CONFIG.DECK_SIZE) {
      const offer = DraftScene.offer(d, pool);
      for (let p = 0; p < CONFIG.DRAFT_PICKS && d.length < CONFIG.DECK_SIZE; p++) {
        const ok = offer.filter((k) => d.filter((x) => x === k).length < max);
        if (!ok.length) break;
        const k = Phaser.Utils.Array.GetRandom(ok);
        d.push(k);
        offer.splice(offer.indexOf(k), 1);
      }
    }
    return d;
  }

  function makeBot(side, scene, deck, team) {
    return side === 'naive' ? new NaiveBot(scene, deck, team) : new EnemyAI(scene, deck, side, team);
  }

  // 전투 화면을 새로 열고 시작 연출을 건너뛴 상태로 돌려준다
  async function freshBattle() {
    ['Title', 'HowTo', 'Lobby', 'Draft', 'DuelDraft', 'Result', 'Battle'].forEach((k) => game.scene.stop(k));
    await wait(20);
    Math.random = realRandom;
    game.scene.start('Battle', { deck: ['swordsman', 'archer', 'giant', 'mage'], enemyDeck: ['scout', 'griffon', 'giant', 'mage'] });
    const b = game.scene.getScene('Battle');
    for (let i = 0; i < 300; i++) {
      if (b.sys.settings.status === Phaser.Scenes.RUNNING && b.towers && b.timeLeft > CONFIG.MATCH_SECONDS - 1) break;
      await wait(10);
    }
    if (b.sys.settings.status !== Phaser.Scenes.RUNNING) throw new Error('전투 화면이 열리지 않음');
    b.skipIntro(); // 시작 연출(VS·3·2·1)은 계산과 상관없음
    return b;
  }

  // 한 판. seed 가 있으면 고정 씨앗, decks 가 없으면 씨앗으로 덱도 뽑는다.
  // lvA·lvB = 카드 레벨 (아래·위 편, 기본 1 = 레벨 없는 판과 똑같은 계산)
  async function playGame({ seed = null, sideA = 'normal', sideB = 'normal', deckA = null, deckB = null, lvA = 1, lvB = 1 }) {
    const b = await freshBattle();
    // 여기부터 끝까지 끊김 없이 한 번에 진행한다 (Phaser 화면 갱신이 끼어들지 않음)
    if (seed !== null) Math.random = mulberry32(seed);
    try {
      deckA = deckA ? deckA.slice() : randomDeck();
      deckB = deckB ? deckB.slice() : randomDeck();
      b.deck = deckA;
      b.enemyDeck = deckB;
      b.cycle = new CardCycle(deckA);
      b.levels = (lvA !== 1 || lvB !== 1) ? { player: Object.fromEntries(KEYS.map((k) => [k, lvA])), enemy: lvB } : null;
      b.timeLeft = CONFIG.MATCH_SECONDS;
      b.energy = CONFIG.ENERGY_START;
      b.towerList.forEach((t) => { t.cooldown = 0.5; });
      b.ai = makeBot(sideB, b, deckB, 'enemy');
      const pa = makeBot(sideA, b, deckA, 'player');
      const spawned = { player: {}, enemy: {} };
      const origSpawn = b.spawnUnit;
      b.spawnUnit = function (k, t, x, y) {
        const u = origSpawn.call(this, k, t, x, y);
        if (u) spawned[t][k] = (spawned[t][k] || 0) + 1;
        return u;
      };
      const origCast = b.castSpell; // 주문을 낸 횟수도 같이 센다 (RR-14)
      b.castSpell = function (k, t, x, y) {
        const sp = origCast.call(this, k, t, x, y);
        if (sp) spawned[t][k] = (spawned[t][k] || 0) + 1;
        return sp;
      };
      let steps = 0;
      while (b.phase === 'playing' && steps < 5000) { pa.update(0.05); b.update(0, 50); steps++; }
      b.spawnUnit = origSpawn;
      b.castSpell = origCast;
      const r = b.lastResult || { result: 'draw', reason: 'steps' };
      const left = b.units.filter((u) => u.alive);
      const sig = fnv(JSON.stringify(left.map((u) => [u.key, u.team, u.tier, u.x.toFixed(4), u.y.toFixed(4), +u.hp.toFixed(4)])));
      const g = {
        seed, sideA, sideB, deckA, deckB,
        result: r.result, reason: r.reason,
        hp: [b.towers.player.map((t) => Math.ceil(t.hp)), b.towers.enemy.map((t) => Math.ceil(t.hp))],
        broke: [b.brokeBy('player'), b.brokeBy('enemy')],
        overtime: !!b.overtime,
        seconds: +(steps * 0.05).toFixed(2),
        spawnedCards: [b.stats.player.spawned, b.stats.enemy.spawned],
        merges: [b.stats.player.merges, b.stats.enemy.merges],
        unitsLeft: [left.filter((u) => u.team === 'player').length, left.filter((u) => u.team === 'enemy').length],
        steps, sig, spawned,
      };
      // 예전 임시 스크립트와 같은 한 줄 (씨앗:결과:내탑:상대탑:내소환:상대소환:내합체:상대합체:걸음)
      g.line = [seed, String(g.result)[0], g.hp[0].join('/'), g.hp[1].join('/'), g.spawnedCards[0], g.spawnedCards[1], g.merges[0], g.merges[1], steps].join(':');
      return g;
    } finally {
      Math.random = realRandom;
    }
  }

  // 고정 씨앗 90판: 보통 대 보통 60판(씨앗 1~60) + 초보 흉내 대 쉬움 30판(씨앗 101~130)
  async function seededBatch() {
    const out = [];
    for (let s = 1; s <= 60; s++) out.push(await playGame({ seed: s, sideA: 'normal', sideB: 'normal' }));
    for (let s = 101; s <= 130; s++) out.push(await playGame({ seed: s, sideA: 'naive', sideB: 'easy' }));
    return out;
  }

  // 유닛별 승률용: n 쌍의 덱을 씨앗으로 뽑고, 자리를 바꿔 한 번 더 (아래·위 자리 유불리 상쇄) → 2n 판
  async function ratesBatch({ n = 250, seed = 1, sideA = 'normal', sideB = 'normal', lvA = 1, lvB = 1 } = {}) {
    const games = [];
    for (let i = 0; i < n; i++) {
      const s = seed * 100000 + i;
      Math.random = mulberry32(s);
      const deckA = randomDeck();
      const deckB = randomDeck();
      Math.random = realRandom;
      games.push(await playGame({ seed: s, sideA, sideB, deckA, deckB, lvA, lvB }));
      const g = await playGame({ seed: s + 50000, sideA: sideB, sideB: sideA, deckA: deckB, deckB: deckA, lvA: lvB, lvB: lvA });
      games.push({ ...g, swapped: true });
    }
    return games;
  }

  // 자리 바꾼 판은 덱 기준으로 되돌려서 센다
  function normalize(games) {
    const flip = { win: 'lose', lose: 'win' };
    return games.map((g) => (g.swapped ? { ...g, deckA: g.deckB, deckB: g.deckA, sideA: g.sideB, sideB: g.sideA, result: flip[g.result] || g.result } : g));
  }

  // 유닛별 "덱에 있을 때" 승률 (양쪽 덱 모두 집계, 무승부 0.5) + 같은 카드 2장 덱의 승률
  function unitRates(games) {
    const st = {};
    KEYS.forEach((k) => (st[k] = { games: 0, score: 0, dupGames: 0, dupScore: 0, cards: 0 }));
    for (const g of normalize(games)) {
      const sA = g.result === 'win' ? 1 : g.result === 'lose' ? 0 : 0.5;
      for (const [deck, s, team] of [[g.deckA, sA, 'player'], [g.deckB, 1 - sA, 'enemy']]) {
        new Set(deck).forEach((k) => { if (!st[k]) return; st[k].games++; st[k].score += s; });
        KEYS.forEach((k) => { if (deck.filter((x) => x === k).length >= 2) { st[k].dupGames++; st[k].dupScore += s; } });
      }
      // 실제로 낸 카드 수 (자리 바꾼 판은 편이 바뀌어 있음)
      const sp = g.swapped ? { player: g.spawned.enemy, enemy: g.spawned.player } : g.spawned;
      for (const t of ['player', 'enemy']) for (const [k, c] of Object.entries(sp[t])) if (st[k]) st[k].cards += c;
    }
    return KEYS.map((k) => ({
      key: k,
      name: UNITS[k].name,
      decks: st[k].games,
      winRate: st[k].games ? +(st[k].score / st[k].games).toFixed(3) : null,
      dupDecks: st[k].dupGames,
      dupWinRate: st[k].dupGames ? +(st[k].dupScore / st[k].dupGames).toFixed(3) : null,
      cardsPlayed: st[k].cards,
    }));
  }

  function summarize(games) {
    const n = games.length;
    const w = games.filter((g) => g.result === 'win').length;
    const l = games.filter((g) => g.result === 'lose').length;
    const avg = (f) => n ? +(games.reduce((a, g) => a + f(g), 0) / n).toFixed(2) : null;
    return {
      games: n, A_win: w, B_win: l, draw: n - w - l, A_rate: n ? +(w / n).toFixed(3) : null,
      towerKO: games.filter((g) => g.reason === 'tower').length,           // 본진을 깨서 끝난 판
      overtime: games.filter((g) => g.overtime).length,                     // 연장전까지 간 판
      overtimeRate: n ? +(games.filter((g) => g.overtime).length / n).toFixed(3) : null,
      avgSeconds: avg((g) => g.seconds || 0),                                // 평균 판 길이(초)
      avgBroke: avg((g) => (g.broke ? g.broke[0] + g.broke[1] : 0)),        // 한 판에 깨진 탑 수
    };
  }

  window.SIM = { pool: null, playGame, seededBatch, ratesBatch, unitRates, summarize, normalize, randomDeck, mulberry32, NaiveBot };
})();
