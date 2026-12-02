// 친구 대결: 두 폰의 전투를 똑같이 맞춘다 ("방장 계산" 방식).
//
//   방장 폰(host)  전투를 혼자 계산한다. 아래쪽 편 = 방장, 위쪽 편 = 친구.
//                  친구 폰이 보낸 "카드 내기"를 받아 위쪽 편에 소환하고,
//                  1초에 15번 전투 상태(유닛 위치·체력, 탑 체력, 남은 시간, 친구 에너지)와 그 사이 일어난 일(공격, 피해, 쓰러짐, 합체)을 보낸다.
//   친구 폰(guest) 계산하지 않고 받은 상태를 그린다. 화면을 180도 뒤집어서 자기 진영이 아래로 보인다.
//                  받은 상태를 0.12초 늦게 보여 주면서 사이를 부드럽게 이어 그린다.
//
// 공평하게: 친구 폰의 카드는 방장에게 도착하는 데 시간이 걸리므로, 방장 카드도 그만큼(최대 0.15초) 늦게 소환한다.
// 주문 카드(RR-14): 방장이 효과(피해·끌기·멈춤)를 계산하고, 상대 폰에는 일 'sp'(주문 종류·편·자리)를 보내 같은 연출을 그린다.
//   피해는 'h', 쓰러짐은 'd', 끌려간 자리는 상태(유닛 위치), 멈춤은 상태 비트 8 로 따라온다.
// 카드를 놓는 순간 양쪽 다 그 자리에 반투명 그림이 바로 떠서 늦게 느껴지지 않는다.
const DUEL = (() => {
  const KEYS = Object.keys(UNITS);
  const KEYIDX = Object.fromEntries(KEYS.map((k, i) => [k, i]));
  const L = CONFIG.LAYOUT;
  const FLIP_Y = L.ARENA_TOP + L.ARENA_BOTTOM; // 경기장 위아래 뒤집기: y → FLIP_Y - y
  const flip = (x, y) => [CONFIG.WIDTH - x, FLIP_Y - y];

  const state = { hostDeck: null, guestDeck: null };

  // ---------------- 화면 가운데 안내 (연결 기다리는 중 등) ----------------
  function overlay(scene, depth = 4800) {
    const { WIDTH, HEIGHT } = CONFIG;
    const c = scene.add.container(0, 0).setDepth(depth).setVisible(false);
    const bg = scene.add.rectangle(0, SCREEN.TOP, WIDTH, SCREEN.H, 0x0b0e1a, 0.7).setOrigin(0).setInteractive(); // 뒤 화면 터치 막기
    const box = scene.add.graphics();
    drawPanel(box, 70, HEIGHT / 2 - 150, WIDTH - 140, 300, { r: 28 });
    const title = scene.add.text(WIDTH / 2, HEIGHT / 2 - 80, '', {
      fontFamily: CONFIG.FONT, fontSize: '38px', fontStyle: 'bold', color: '#ffd23f', align: 'center',
    }).setOrigin(0.5);
    const sub = scene.add.text(WIDTH / 2, HEIGHT / 2 - 10, '', {
      fontFamily: CONFIG.FONT, fontSize: '26px', color: '#c9cfe8', align: 'center', wordWrap: { width: WIDTH - 200 },
    }).setOrigin(0.5);
    c.add([bg, box, title, sub]);
    let btn = null;
    let dots = 0;
    const timer = scene.time.addEvent({ delay: 400, loop: true, callback: () => {
      if (!c.visible || !c.anim) return;
      dots = (dots + 1) % 4;
      title.setText(c.anim + '.'.repeat(dots));
    } });
    return {
      show(t, s = '', animate = false) {
        c.anim = animate ? t : null;
        title.setText(t);
        sub.setText(s);
        c.setVisible(true);
      },
      button(label, fn, color) {
        if (btn) btn.destroy();
        btn = createButton(scene, WIDTH / 2, HEIGHT / 2 + 85, 340, 90, label, fn, color);
        btn.setDepth(depth + 1);
        c.add(btn);
      },
      hide() {
        c.setVisible(false);
        if (btn) { btn.destroy(); btn = null; }
      },
      get visible() { return c.visible; },
      destroy() { timer.remove(); c.destroy(); },
    };
  }

  // 카드를 놓은 자리에 바로 뜨는 반투명 그림 (실제 소환 전까지)
  function marker(scene, key, team, x, y) {
    const def = UNITS[key];
    if (def.spell) {
      // 주문: 범위 원 + 카드 그림 (효과가 시작될 때까지)
      const c = scene.add.container(x, y).setDepth(-2).setAlpha(0.7);
      c.add(scene.add.circle(0, 0, def.spell.radius, CONFIG.COLORS[team], 0.14).setStrokeStyle(4, CONFIG.COLORS[team], 0.7));
      const icon = scene.add.image(0, 0, def.art);
      icon.setScale(Math.min(64 / icon.width, 64 / icon.height));
      c.add(icon);
      scene.tweens.add({ targets: c, alpha: 0.35, duration: 220, yoyo: true, repeat: -1 });
      return c;
    }
    const c = scene.add.container(x, y).setDepth(y + 0.5).setAlpha(0.55);
    const r = unitArtR(def);
    const lift = def.flying ? (ART.placement(def.art).lift || 1.2) * r : 0;
    for (const o of BattleScene.spawnOffsets(def)) {
      c.add(ART.place(scene.add.image(o.x, o.y, 'unit_base_' + team), 'unit_base_' + team, r, o.y));
      c.add(ART.place(scene.add.image(o.x, o.y, def.art), def.art, r, o.y - lift));
    }
    scene.tweens.add({ targets: c, alpha: 0.3, duration: 220, yoyo: true, repeat: -1 });
    return c;
  }

  // 오른쪽 위: 응답 시간과 연결 종류
  function netLabel(scene) {
    const t = scene.topRightText;
    if (!t) return;
    const ms = NET.rtt;
    const color = !ms ? '#8a93b8' : ms < 120 ? '#7ee08a' : ms < 250 ? '#ffd23f' : '#ff7a7a';
    t.setText(ms ? `${ms}ms${NET.route ? '\n' + NET.route : ''}` : '연결 중');
    t.setColor(color);
    t.setFontSize(NET.route ? 18 : 22);
  }

  // ---------------- 방장 폰 ----------------
  class RemoteSide {
    // 방장 폰에서 친구(위쪽 편)의 에너지를 센다. 혼자 하기의 EnemyAI 자리에 들어간다.
    constructor(scene) { this.s = scene; this.energy = CONFIG.ENERGY_START; }
    update(dt) { this.energy = Math.min(CONFIG.ENERGY_MAX, this.energy + CONFIG.ENERGY_PER_SECOND * this.s.energyRate() * dt); }
  }

  class DuelHost {
    constructor(scene) {
      this.s = scene;
      scene.ai = new RemoteSide(scene);
      this.events = [];
      this.snapTimer = 0;
      this.seq = 0;
      this.lastAck = 0;
      this.queue = [];      // 늦춰서 소환할 내 카드
      this.labelTimer = 0;
      this.ov = overlay(scene);
      NET.handle(scene, { dep: (m) => this.onDeploy(m), emo: (m) => scene.showEmote('enemy', m.e | 0) });
      NET.onStatus(scene, (st) => this.onStatus(st));
    }

    get delayMs() {
      return Math.min(CONFIG.NET.DEPLOY_DELAY_MAX, NET.rtt / 2);
    }

    localDeploy(key, x, y, slot) {
      const s = this.s;
      s.energy -= UNITS[key].cost;
      this.queue.push({ key, x, y, at: performance.now() + this.delayMs, marker: marker(s, key, 'player', x, y) });
      if (slot >= 0) s.playSlot(slot); // 카드는 바로 손에서 빠지고 다음 카드가 들어온다
    }

    // 친구 폰이 낸 카드 (좌표는 이미 방장 화면 기준)
    onDeploy(m) {
      const s = this.s;
      const def = UNITS[m.k];
      let why = '';
      if (s.phase !== 'playing') why = 'end';
      else if (!def || !s.enemyDeck.includes(m.k)) why = 'card';
      else if (s.ai.energy < def.cost) why = 'energy';
      else if (def.spell ? !s.inField(m.x, m.y) : !s.inZone('enemy', m.x, m.y)) why = 'zone';
      if (!why) {
        if (s.playCard(m.k, 'enemy', m.x, m.y)) s.ai.energy -= def.cost;
        else why = 'zone';
      }
      this.lastAck = Math.max(this.lastAck, m.q);
      if (why) NET.send({ t: 'nak', q: m.q, why });
      this.snapTimer = 1e9; // 다음 프레임에 바로 상태 보내기
    }

    // 탑 번호: 방장 아래쪽 편(player) 탑 -1·-2·-3, 위쪽 편(enemy) 탑 -4·-5·-6 (본진·왼쪽·오른쪽 순)
    ref(o) {
      if (!o) return 0;
      if (o.isTower) return -(1 + (o.team === 'player' ? 0 : 3) + o.idx);
      return o.id;
    }

    // 상대 폰에 보여 줄 일 모으기 (BattleScene.netEvent 에서 부른다)
    event(type, a, b, c, d) {
      const ev = this.events;
      if (type === 'sp') { ev.push(['sp', KEYIDX[a], b === 'player' ? 0 : 1, Math.round(c), Math.round(d)]); return; } // 주문 (종류·편·자리)
      if (type === 'a') ev.push(['a', this.ref(a), this.ref(b)]);
      else if (type === 'h') ev.push(['h', this.ref(a), Math.round(b)]);
      else if (type === 'd') ev.push(['d', a.id]);
      else if (type === 'm') ev.push(['m', a.id, b.id]);
      else if (type === 'x') ev.push(['x', Math.round(a), Math.round(b), c]);
      else if (type === 'hl') ev.push(['hl', a.id, Math.round(b)]);   // 회복 받음 (치유사)
      else if (type === 'hs') ev.push(['hs', a.id]);                  // 치유사의 회복 고리
      else if (type === 'c') ev.push(['c', a.id]);                    // 돌격 시작 (망치 돌격병)
    }

    // false 를 돌려주면 이번 프레임은 전투를 진행하지 않는다 (멈춤)
    beforeUpdate(delta) {
      const s = this.s;
      this.labelTimer -= delta;
      if (this.labelTimer <= 0) { this.labelTimer = 500; netLabel(s); }
      if (s.phase === 'playing') {
        const st = NET.status;
        if (st === 'waiting') { this.pause('연결을 기다리는 중', '잠깐만 기다려 주세요. 20초 안에 다시 연결되면 이어서 해요.'); return false; }
        if (st === 'away') { this.pause(`${PROFILE.josa(oppLabel(), '이', '가')} 잠깐 화면을 나갔어요`, '돌아오면 이어서 해요.'); return false; }
        if (this.ov.visible) this.ov.hide();
      }
      const now = performance.now();
      while (this.queue.length && this.queue[0].at <= now) {
        const q = this.queue.shift();
        q.marker.destroy();
        if (!s.playCard(q.key, 'player', q.x, q.y) && s.phase === 'playing') s.energy += UNITS[q.key].cost;
      }
      return true;
    }

    pause(title, sub) {
      if (!this.ov.visible) this.s.cancelDrag();
      if (!this.ov.visible || this.ov.title !== title) { this.ov.show(title, sub, true); this.ov.title = title; }
      this.snapTimer = 0;
    }

    afterUpdate(delta) {
      this.snapTimer += delta;
      const hz = NET.route === '중계' ? CONFIG.NET.SNAPSHOT_HZ_RELAY : CONFIG.NET.SNAPSHOT_HZ;
      if (this.snapTimer >= 1000 / hz) {
        this.snapTimer = 0;
        this.sendSnap();
      }
    }

    sendSnap() {
      const s = this.s;
      const u = [];
      for (const x of s.units) {
        if (!x.alive) continue;
        // 상태 비트: 1 방패 있음 · 2 느려짐 · 4 돌격 중 · 8 멈춤(회오리), 그리고 방패 체력
        const st = (x.shieldHp > 0 ? 1 : 0) | (x.slowT > 0 ? 2 : 0) | (x.charging ? 4 : 0) | (x.stunT > 0 ? 8 : 0);
        u.push([x.id, KEYIDX[x.key], x.team === 'player' ? 0 : 1, Math.round(x.x), Math.round(x.y), Math.ceil(x.hp), x.tier, st, Math.ceil(x.shieldHp || 0)]);
      }
      NET.send({
        t: 's',
        n: ++this.seq,
        ht: Math.round(performance.now()),
        tl: Math.round(s.timeLeft * 100) / 100,
        e: Math.round(s.ai.energy * 100) / 100,
        tw: [...s.towers.player, ...s.towers.enemy].map((t) => Math.ceil(t.hp)), // 방장 기준 탑 6개 체력
        aw: (s.towers.player[0].awake ? 1 : 0) | (s.towers.enemy[0].awake ? 2 : 0),   // 본진 탑 깨어남
        ot: s.overtime ? 1 : 0,                                                       // 연장전
      ph: s.phase === 'intro' ? 0 : s.phase === 'playing' ? 1 : 2, // 친구 폰은 방장이 '시작'할 때 함께 시작
        u,
        ev: this.events,
        aq: this.lastAck,
      });
      this.events = [];
    }

    onEnd(data) {
      this.sendSnap(); // 마지막 장면(탑 무너짐)까지 먼저 보내고
      NET.send({ t: 'end', r: data.result, why: data.reason, st: data.stats });
      this.ov.hide();
    }

    onStatus(st) {
      if (this.s.phase !== 'playing') return;
      if (st === 'lost' || st === 'bye' || st === 'version') this.s.endMatch('void', st === 'bye' ? 'left' : 'void');
    }
  }

  // ---------------- 친구 폰 ----------------
  class DuelGuest {
    constructor(scene) {
      this.s = scene;
      scene.ai = null;
      this.byId = new Map();
      this.buf = [];          // 받은 상태 (보여 줄 시간이 될 때까지)
      this.prev = null;       // 마지막으로 보여 준 상태
      this.offset = null;     // 방장 시계 → 내 시계
      this.pending = [];      // 방장 답을 기다리는 내 카드
      this.seq = 0;
      this.serverEnergy = CONFIG.ENERGY_START;
      this.energyAt = performance.now();
      this.lastSnapAt = performance.now();
      this.labelTimer = 0;
      this.ended = false;
      this.ov = overlay(scene);
      NET.handle(scene, {
        s: (m) => this.onSnap(m),
        nak: (m) => this.onNak(m),
        end: (m) => this.onEndMsg(m),
        emo: (m) => scene.showEmote('enemy', m.e | 0),
      });
      NET.onStatus(scene, (st) => this.onStatus(st));
    }

    localDeploy(key, x, y, slot) {
      const s = this.s;
      if (NET.status !== 'ok') {
        s.toast('연결을 기다리는 중이에요', '#ffb0b0', 30);
        return;
      }
      const [hx, hy] = flip(x, y);
      const q = ++this.seq;
      NET.send({ t: 'dep', q, k: key, x: Math.round(hx), y: Math.round(hy) });
      // 카드는 바로 손에서 빼고(다음 카드가 들어옴), 방장이 거절하면 되돌린다
      const snap = s.cycle.snapshot();
      if (slot >= 0) s.playSlot(slot);
      this.pending.push({ q, cost: UNITS[key].cost, marker: marker(s, key, 'player', x, y), acked: false, snap, spell: !!UNITS[key].spell });
    }

    onSnap(m) {
      const now = performance.now();
      const sample = now - m.ht;
      // 방장 시계와 내 시계의 차이 (가장 빨리 도착한 것 기준, 아주 천천히 다시 맞춘다)
      this.offset = this.offset === null ? sample : Math.min(this.offset + 0.05, sample);
      this.buf.push(m);
      if (this.buf.length > 60) this.buf.shift();
      this.lastSnapAt = now;
      this.serverEnergy = m.e;
      this.energyAt = now;
      // 방장이 처리한 내 카드: 에너지는 이제 방장 값에 들어 있다. 그림은 유닛이 나타날 즈음 지운다
      for (const p of this.pending) {
        if (!p.acked && p.q <= m.aq) {
          p.acked = true;
          this.s.time.delayedCall(this.interpMs() + 40, () => p.marker.destroy());
        }
      }
      this.pending = this.pending.filter((p) => !p.acked);
    }

    onNak(m) {
      const p = this.pending.find((x) => x.q === m.q);
      if (p) {
        p.marker.destroy();
        // 거절된 카드는 손으로 되돌린다 (그 뒤에 낸 카드가 없을 때만: 있으면 순서가 꼬이므로 그대로 둔다)
        if (this.pending[this.pending.length - 1] === p && p.snap) { this.s.cycle.restore(p.snap); this.s.rebuildHand(); }
      }
      this.pending = this.pending.filter((x) => x.q !== m.q);
      const zoneMsg = p && p.spell ? '전장 안에 놓아 주세요' : '내 진영(아래쪽)에만 놓을 수 있어요';
      const msg = { energy: '에너지가 부족해요', zone: zoneMsg, end: '', card: '' }[m.why];
      if (msg) {
        this.s.toast(msg, '#ffb0b0', 30);
        SOUND.play(this.s, 'invalid');
      }
    }

    // 방장 화면 기준 팀 → 내 화면 팀 (방장 'player' = 나에게는 상대)
    team(bit) { return bit === 0 ? 'enemy' : 'player'; }

    // 방장 기준 탑 번호 → 내 화면의 탑. 방장 아래쪽 편 = 내 화면 위쪽, 좌우도 뒤집혀 왼쪽·오른쪽 날개가 바뀐다
    hostTower(hostTeamIdx, idx) {
      const team = hostTeamIdx === 0 ? 'enemy' : 'player';
      const mine = idx === 0 ? 0 : 3 - idx;
      return this.s.towers[team][mine];
    }

    resolve(ref) {
      if (ref < 0 && ref >= -6) { const n = -ref - 1; return this.hostTower(Math.floor(n / 3), n % 3); }
      return this.byId.get(ref) || null;
    }

    beforeUpdate(delta) {
      const s = this.s;
      const now = performance.now();
      const dt = Math.min(delta, 50) / 1000 * (s.phase === 'ending' ? 0.25 : 1);
      this.labelTimer -= delta;
      if (this.labelTimer <= 0) { this.labelTimer = 500; netLabel(s); }

      // 멈춤 안내
      if (s.phase === 'playing') {
        const st = NET.status;
        if (st === 'waiting') this.pause('연결을 기다리는 중', '잠깐만 기다려 주세요. 20초 안에 다시 연결되면 이어서 해요.');
        else if (st === 'away') this.pause(`${PROFILE.josa(oppLabel(), '이', '가')} 잠깐 화면을 나갔어요`, '돌아오면 이어서 해요.');
        else if (now - this.lastSnapAt > 1500) this.pause(`${oppLabel()} 화면을 기다리는 중`, '');
        else if (this.ov.visible) this.ov.hide();
      }

      // 보여 줄 시간이 된 상태를 차례로 적용
      if (this.offset !== null) {
        const renderT = now - this.offset - this.interpMs();
        while (this.buf.length && this.buf[0].ht <= renderT) {
          const m = this.buf.shift();
          this.apply(m, renderT - m.ht > 1000); // 1초 넘게 밀린 것은 연출 없이 상태만
          this.prev = m;
        }
        // 다음 상태와의 사이를 부드럽게
        const next = this.buf[0];
        let k = 0;
        if (next && this.prev) {
          if (!next.pos) next.pos = new Map(next.u.map((e) => [e[0], flip(e[3], e[4])]));
          k = Phaser.Math.Clamp((renderT - this.prev.ht) / Math.max(1, next.ht - this.prev.ht), 0, 1);
        }
        for (const u of this.byId.values()) {
          if (!u.alive) continue;
          let x = u.px;
          let y = u.py;
          const np = next && next.pos && next.pos.get(u.id);
          if (np) { x += (np[0] - u.px) * k; y += (np[1] - u.py) * k; }
          const moving = Math.abs(x - u.x) + Math.abs(y - u.y) > 0.05;
          u.x = x;
          u.y = y;
          u.animate(dt, moving);
        }
      }
      s.updateProjectiles(dt);

      // 내 에너지 = 방장이 알려 준 값 + 그 뒤로 찬 만큼 - 답을 기다리는 카드
      const running = s.phase === 'playing' && !this.ov.visible;
      const since = running ? (now - this.energyAt) / 1000 : 0;
      const spent = this.pending.reduce((a, p) => a + p.cost, 0);
      s.energy = Phaser.Math.Clamp(this.serverEnergy + since * CONFIG.ENERGY_PER_SECOND * s.energyRate(), 0, CONFIG.ENERGY_MAX) - spent;

      // 남은 10초 째깍
      if (s.phase === 'playing') {
        const sec = Math.ceil(s.timeLeft);
        if (sec <= 10 && sec > 0 && sec !== s.lastTick) {
          s.lastTick = sec;
          SOUND.play(s, 'tick');
        }
        s.refreshDrag();
      }
      return false;
    }

    pause(title, sub) {
      if (!this.ov.visible) this.s.cancelDrag();
      if (!this.ov.visible || this.ov.title !== title) { this.ov.show(title, sub, true); this.ov.title = title; }
    }

    interpMs() {
      return NET.route === '중계' ? CONFIG.NET.INTERP_MS_RELAY : CONFIG.NET.INTERP_MS;
    }

    apply(m, quiet) {
      const s = this.s;
      // 1) 새로 나온 유닛
      const seen = new Set();
      for (const e of m.u) {
        const [id, ki, tb, hx, hy, hp, tier, st, sh] = e;
        seen.add(id);
        const [x, y] = flip(hx, hy);
        let u = this.byId.get(id);
        if (!u) {
          const key = KEYS[ki];
          u = new Unit(s, key, this.team(tb), x, y);
          u.id = id;
          this.byId.set(id, u);
          if (!quiet) {
            // 땅에 내려앉는 먼지 (정찰대처럼 한 장에 여러 마리면 한 번만)
            if (this.dustSnap !== m.n || this.dustKey !== key + tb) {
              this.dustSnap = m.n;
              this.dustKey = key + tb;
              s.landFx(x, y, unitRadius(u.def) * ((u.def.count || 1) > 1 ? 2.2 : 1));
            }
            const snd = { scout: 'deploy_scout', griffon: 'deploy_griffon', giant: 'deploy_giant' }[key] || 'deploy';
            SOUND.play(s, snd, u.team === 'enemy' ? 0.6 : 1);
          }
        }
        u.px = x;
        u.py = y;
        u.snapHp = hp;
        u.snapTier = tier;
        u.netSt = st || 0;
        u.snapSh = sh || 0;
      }
      // 2) 그 사이 일어난 일
      if (!quiet) {
        for (const ev of m.ev) {
          if (ev[0] === 'a') this.attackFx(this.resolve(ev[1]), this.resolve(ev[2]));
          else if (ev[0] === 'h') { const t = this.resolve(ev[1]); if (t && (t.isTower || t.alive)) t.hitFx(ev[2]); }
          else if (ev[0] === 'd') { const u = this.byId.get(ev[1]); if (u && u.alive) u.die(); this.byId.delete(ev[1]); }
          else if (ev[0] === 'm') this.mergeFx(this.byId.get(ev[1]), this.byId.get(ev[2]));
          else if (ev[0] === 'x') { const [x, y] = flip(ev[1], ev[2]); s.splashFx(x, y, ev[3], ev[3] === (UNITS.turtle && UNITS.turtle.splash)); }
          else if (ev[0] === 'hl') s.healFx(this.byId.get(ev[1]), ev[2]);
          else if (ev[0] === 'hs') s.healPulseFx(this.byId.get(ev[1]));
          else if (ev[0] === 'c') { const u = this.byId.get(ev[1]); if (u) u.chargeFx(); }
          else if (ev[0] === 'sp') { const [x, y] = flip(ev[3], ev[4]); s.spellFx(KEYS[ev[1]], this.team(ev[2]), x, y); }
        }
      }
      // 3) 체력·단계 맞추기, 없어진 유닛 지우기
      for (const [id, u] of this.byId) {
        if (!seen.has(id)) {
          if (u.alive) u.remove();
          this.byId.delete(id);
          continue;
        }
        if (u.snapTier !== u.tier) {
          u.tier = u.snapTier;
          u.applyTier(1);
        }
        u.hp = u.snapHp;
        if (u.shieldHp > 0 && u.snapSh <= 0) u.shieldBreakFx();
        u.shieldHp = u.snapSh;
        u.refreshBar();
      }
      s.units = Array.from(this.byId.values());
      // 4) 탑 6개 (방장 기준 순서 → 내 화면의 탑), 본진 깨어남, 연장전
      m.tw.forEach((hp, i) => this.towerHp(this.hostTower(Math.floor(i / 3), i % 3), hp, quiet));
      if (m.aw & 1) this.hostTower(0, 0).wake(!quiet);
      if (m.aw & 2) this.hostTower(1, 0).wake(!quiet);
      s.overtime = !!m.ot;
      s.timeLeft = m.tl;
      if (m.ph >= 1 && s.phase === 'intro') s.finishIntro();
    }

    towerHp(tower, hp, quiet) {
      const wasAlive = tower.alive;
      tower.hp = hp;
      tower.refreshBar();
      if (wasAlive && hp <= 0) {
        tower.crumble();
        if (!quiet) {
          this.s.explode(tower.x, tower.y + tower.look.boomY);
          SOUND.play(this.s, 'tower_down');
          HAPTIC.buzz('tower');
        }
      }
    }

    attackFx(src, target) {
      if (!src || !target) return;
      const s = this.s;
      if (src.isTower) {
        if (!src.alive) return;
        s.fireProjectile(src, target, 'proj_ball', 0, CONFIG.TOWER.PROJECTILE_SPEED, src.x, src.y + src.look.shootY, 0, true);
        return;
      }
      if (!src.alive) return;
      if (src.isRanged) {
        s.fireProjectile(src, target, src.def.projectile, 0, src.def.projectileSpeed || 600,
          src.x, src.y + src.look.shootY * src.artR - src.lift, src.def.splash || 0, true);
      }
      src.attackFx(target);
    }

    mergeFx(keep, gone) {
      if (gone && gone.alive) gone.remove();
      if (gone) this.byId.delete(gone.id);
      if (!keep || !keep.alive) return;
      const s = this.s;
      keep.tier = Math.min(CONFIG.MERGE.MAX_TIER, keep.tier + 1);
      keep.applyTier(1);
      keep.mergePose();
      s.mergeFx(keep.x, keep.y, keep.tier);
      SOUND.play(s, keep.tier >= CONFIG.MERGE.MAX_TIER ? 'merge_max' : 'merge');
      if (keep.team === 'player') HAPTIC.buzz('merge');
    }

    // 방장이 알려 준 결과. 화면이 따라잡을 때쯤(0.12초 뒤) 끝낸다
    onEndMsg(m) {
      if (this.ended) return;
      this.ended = true;
      const s = this.s;
      s.time.delayedCall(this.interpMs() + 60, () => {
        if (s.phase !== 'playing') return;
        // 이 폰 기준으로 바꾸기: 방장이 이기면 나는 진 것
        s.stats = { player: m.st.enemy, enemy: m.st.player };
        const r = { win: 'lose', lose: 'win', draw: 'draw' }[m.r] || m.r;
        this.ov.hide();
        s.endMatch(r, m.why);
      });
    }

    onStatus(st) {
      if (this.s.phase !== 'playing' || this.ended) return;
      if (st === 'lost' || st === 'bye' || st === 'version') {
        this.ended = true;
        this.ov.hide();
        this.s.endMatch('void', st === 'bye' ? 'left' : 'void');
      }
    }
  }

  // ---------------- 화면 사이 이동 ----------------
  function attach(scene) {
    scene.duel = scene.mode === 'host' ? new DuelHost(scene) : new DuelGuest(scene);
  }

  // 방장: 두 덱으로 전투 시작 (친구 폰에도 알림)
  function startBattle(scene) {
    NET.clearQueue(['s', 'end', 'nak']);
    NET.send({ t: 'start', hd: state.hostDeck, gd: state.guestDeck });
    goScene(scene, 'Battle', { mode: 'host', deck: state.hostDeck.slice(), enemyDeck: state.guestDeck.slice() }, ['Battle']);
  }

  // 친구 폰: 방장이 시작을 알림
  function onStart(scene, m) {
    state.hostDeck = m.hd;
    state.guestDeck = m.gd;
    goScene(scene, 'Battle', { mode: 'guest', deck: m.gd.slice(), enemyDeck: m.hd.slice() }, ['Battle']);
  }

  function leave(scene) {
    NET.close();
    KEEPAWAKE.off();
    goScene(scene, 'Title', undefined, ['Battle', 'Result', 'DuelDraft', 'Lobby']);
  }

  // 대결 화면(카드 고르기, 결과)에서 연결이 끝났을 때 안내
  function watchEnd(scene, onGone) {
    NET.onStatus(scene, (st) => {
      if (st === 'lost' || st === 'bye' || st === 'version') onGone(st);
    });
  }

  function goneText(st) {
    if (st === 'bye') return [`${PROFILE.josa(oppLabel(), '이', '가')} 나갔어요`, ''];
    if (st === 'version') { PWA.check(); return ['게임 버전이 달라요', '두 폰 모두 앱을 닫았다 다시 열면 업데이트돼요.']; }
    return ['연결이 끊겼어요', '20초 넘게 연결되지 않았어요.'];
  }

  // 화면에 쓰는 이름 (닉네임이 없으면 '친구' / '나')
  function oppLabel() { return NET.oppName || '친구'; }
  function myLabel() { return SETTINGS.get('nickname', '') || '나'; }

  return { state, attach, startBattle, onStart, leave, overlay, marker, watchEnd, goneText, flip, oppLabel, myLabel };
})();
