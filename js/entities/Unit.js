// 유닛: 가장 가까운 적에게 걸어가서 공격한다. 같은 편·같은 종류·같은 단계끼리 닿으면 합체한다.
//
// 판정(전투 계산)과 모양(연출)은 나뉘어 있다.
//   판정: container 의 x/y, radius, hp, 타이머 — step() 에서만 바뀐다.
//   모양: 안쪽 그림(sprite)의 "자세(pose)" — animate()·트윈이 pose 값만 바꾸고, renderPose() 한 곳에서 그림에 적용한다.
// 연출 코드는 판정 값을 읽기만 하고, Math.random 을 쓰지 않는다(유닛마다 다른 박자는 id 로 만든다).
// 그래서 친구 대결의 상대 폰(계산 없이 그리기만 함)에서도 똑같이 보이고, 고정 씨앗 자동 대전 결과도 그대로다.

// 유닛 종류별 움직임 (UNITS 표를 고치면 친구 대결 버전이 바뀌므로 연출 값은 여기에 둔다)
//   gait   hop 통통 걷기 · stomp 쿵쿵 걷기(걸음마다 먼지) · float 둥실 떠서 미끄러지기 · fly 날갯짓
//   rate   걸음(날갯짓) 빠르기   bob 튀는 높이(radius 배수)   squash 발이 닿을 때 납작함   tilt 기울기(도)
//   attack melee 찌르기 · slam 내려찍기 · shoot 활 반동 · cast 주문(주황빛)
const UNIT_MOTION = {
  swordsman: { gait: 'hop', rate: 11, bob: 0.18, squash: 0.94, tilt: 4, attack: 'melee' },
  archer: { gait: 'hop', rate: 11, bob: 0.16, squash: 0.94, tilt: 4, attack: 'shoot' },
  giant: { gait: 'stomp', rate: 6.2, bob: 0.12, squash: 0.88, tilt: 3, attack: 'slam' },
  mage: { gait: 'float', rate: 3.2, bob: 0.06, squash: 1, tilt: 5, attack: 'cast' },
  scout: { gait: 'hop', rate: 17, bob: 0.12, squash: 0.95, tilt: 6, attack: 'melee' },
  griffon: { gait: 'fly', rate: 7, bob: 0.12, squash: 1, tilt: 9, attack: 'melee' },
  shield: { gait: 'stomp', rate: 8, bob: 0.1, squash: 0.92, tilt: 3, attack: 'melee' },
  healer: { gait: 'float', rate: 3.4, bob: 0.06, squash: 1, tilt: 5, attack: 'cast', castTint: 0x9cf27a },
  kite: { gait: 'fly', rate: 5, bob: 0.14, squash: 1, tilt: 10, attack: 'shoot' },
  frost: { gait: 'float', rate: 3, bob: 0.06, squash: 1, tilt: 5, attack: 'cast', castTint: 0x9ad8ff },
  charger: { gait: 'hop', rate: 12, bob: 0.16, squash: 0.92, tilt: 5, attack: 'slam' },
  turtle: { gait: 'stomp', rate: 4.5, bob: 0.08, squash: 0.9, tilt: 2, attack: 'slam' },
  turtle_baby: { gait: 'hop', rate: 15, bob: 0.14, squash: 0.94, tilt: 6, attack: 'melee' },
};

// 판정 몸 크기 (전장이 커진 만큼 CONFIG.UNIT_SIZE.RADIUS 배). 카드를 끄는 그림·친구 대결 표시도 이 값을 쓴다
function unitRadius(def, tier = 1) {
  return def.radius * CONFIG.UNIT_SIZE.RADIUS * Math.pow(CONFIG.MERGE.SCALE, tier - 1);
}
// 그림 크기 기준 (판정 크기 × ART/RADIUS): 그림은 판정보다 조금 더 크게
function unitArtR(def, tier = 1) {
  return unitRadius(def, tier) * (CONFIG.UNIT_SIZE.ART / CONFIG.UNIT_SIZE.RADIUS);
}

function unitMotion(key, def) {
  if (UNIT_MOTION[key]) return UNIT_MOTION[key];
  // 표에 없는 새 유닛: 특징으로 고른다
  if (def.flying) return UNIT_MOTION.griffon;
  if (def.splash) return UNIT_MOTION.mage;
  if (def.projectile) return UNIT_MOTION.archer;
  if (def.targets === 'tower') return UNIT_MOTION.giant;
  return UNIT_MOTION.swordsman;
}

// 숫자를 목표 쪽으로 rate 만큼 다가가게
function approach(v, to, rate) {
  return v < to ? Math.min(to, v + rate) : Math.max(to, v - rate);
}

class Unit {
  constructor(scene, key, team, x, y, tier = 1, level = 1) {
    this.scene = scene;
    this.id = Unit.nextId = (Unit.nextId || 0) + 1; // 친구 대결에서 두 폰이 같은 유닛을 가리킬 때 쓰는 번호
    this.key = key;
    this.def = UNITS[key];
    this.team = team;
    this.tier = tier;
    this.level = level;              // 카드 레벨 (혼자 하기만, 친구 대결·자동 대전은 1)
    this.alive = true;
    this.flying = !!this.def.flying; // 하늘 유닛: 땅 유닛과 부딪히지 않고, 하늘을 때릴 수 있는 적만 공격 가능
    this.deployTimer = 0.5;          // 막 나온 뒤 잠깐은 움직이지 않음
    this.attackTimer = 0.3;          // 첫 공격까지 준비 시간
    this.target = null;
    // 특수 규칙 상태 (판정). 친구 폰은 방장이 보내 준 상태 비트로 모양만 맞춘다
    this.shieldHp = 0;               // 방패 체력 (방패병)
    this.slowT = 0;                  // 느려진 남은 시간 (서리 마법사에게 맞음)
    this.slowPct = 0;
    this.stunT = 0;                  // 멈춘 남은 시간 (회오리 바람에 잡힘): 움직이지도 공격하지도 않는다
    this.walkRun = 0;                // 쉬지 않고 걸은 시간 (망치 돌격병)
    this.charging = false;           // 돌격 중
    this.healTimer = this.def.heal ? this.def.heal.every : 0;

    // ---- 모양 (판정과 상관없음) ----
    this.motion = unitMotion(key, this.def);
    // 계속 바뀌는 층(animate 가 매 프레임 계산): bob 튀기, sx·sy 숨쉬기·납작, tilt 걸음 기울기
    // 한 번씩 움직이는 층(트윈): lunge 찌르기, recoil 밀림, ax·ay 동작 늘이기, spin 회전, drop 떨어지기, fall 쓰러짐
    this.pose = {
      bob: 0, sx: 1, sy: 1, tilt: 0,
      lungeX: 0, lungeY: 0, recoilX: 0, recoilY: 0, ax: 1, ay: 1, spin: 0, drop: 0, fall: 0,
      hitY: 0, barX: 0, // 맞았을 때 밀림·체력 바 흔들림 (트윈 대신 animate 가 계산: 맞는 일이 아주 잦아서)
    };
    this.hitT = -1;  // 맞은 뒤 지난 시간 (-1 = 없음)
    this.hitAmp = 0;
    this.clock = 0;
    this.walkT = 0;
    this.walkMix = 0;
    this.flapT = 0;
    this.lean = 0;
    this.lastX = x;
    this.lastStep = null;

    this.container = scene.add.container(x, y);
    // 단계 C(코드로 입체감): 발밑 그림자 + 테두리 빛(그림 뒤에 밝은 같은 그림을 살짝 크게, 왼쪽 위로 비켜 깔아 빛 받은 가장자리처럼)
    this.shadow = scene.add.image(0, 0, 'fx_shadow');
    this.base = scene.add.image(0, 0, 'unit_base_' + team);
    this.rim = scene.add.image(0, 0, this.def.art).setTintFill(0xfff6d8).setAlpha(0.55);
    this.sprite = scene.add.image(0, 0, this.def.art);
    this.hpBg = scene.add.rectangle(0, 0, 10, 9, 0x1d1f33).setOrigin(0, 0.5);
    this.hpFill = scene.add.rectangle(0, 0, 10, 5, CONFIG.COLORS[team]).setOrigin(0, 0.5);
    this.tierText = scene.add.text(0, 0, '', {
      fontFamily: CONFIG.FONT, fontSize: '18px', fontStyle: 'bold', color: '#ffe066', stroke: '#1d1f33', strokeThickness: 4,
    }).setOrigin(0.5);
    // 방패 체력 바 (체력 바 위 하늘색 줄)
    this.shBar = scene.add.rectangle(0, 0, 10, 4, 0x8fe3ff).setOrigin(0, 0.5).setVisible(false);
    this.container.add([this.shadow, this.base, this.rim, this.sprite, this.hpBg, this.hpFill, this.shBar, this.tierText]);

    this.applyTier(1);
    this.spawnFx();
  }

  get x() { return this.container.x; }
  get y() { return this.container.y; }
  set x(v) { this.container.x = v; }
  set y(v) { this.container.y = v; }

  // 그림 배치값 (art.js 의 PLACEMENT 표). 숫자는 radius 의 배수.
  get look() {
    return ART.placement(this.def.art);
  }

  // 유닛마다 다른 박자 (0~1). 친구 폰에서는 생성 뒤에 id 가 방장 번호로 바뀌므로 그때그때 계산한다.
  get beat() {
    return ((this.id * 0.6180339887) % 1 + 1) % 1;
  }

  // 단계(tier)에 맞게 크기·체력·공격력을 다시 계산한다.
  applyTier(hpFrac, shieldFrac = 1) {
    const m = CONFIG.MERGE;
    const step = this.tier - 1;
    // radius 는 판정용 몸 크기(부딪힘·사거리·합체). 보이는 그림 크기는 art.js 배치표 × artR 이 정한다.
    this.radius = unitRadius(this.def, this.tier);
    this.artR = unitArtR(this.def, this.tier);
    // 체력·공격 = 기본 × 레벨 배율(1 + 0.08 × (레벨−1)) × 합체 배율(1.8^(단계−1))
    const lv = 1 + CONFIG.LEVEL_STEP * ((this.level || 1) - 1);
    this.maxHp = Math.round(this.def.hp * lv * Math.pow(m.POWER, step));
    this.damage = Math.round(this.def.damage * lv * Math.pow(m.POWER, step));
    this.hp = Math.max(1, Math.round(this.maxHp * hpFrac));
    this.shieldMax = this.def.shield ? Math.round(this.def.shield * lv * Math.pow(m.POWER, step)) : 0;
    this.shieldHp = Math.round(this.shieldMax * shieldFrac);

    const r = this.artR;
    ART.place(this.sprite, this.def.art, r);
    ART.place(this.base, 'unit_base_' + this.team, r);
    // 그림자: 발밑 고리보다 조금 넓고 납작하게 (하늘 유닛은 땅에 더 옅게)
    this.shadow.setDisplaySize(r * 3.0, r * 1.25).setPosition(0, this.base.y + r * 0.05).setAlpha(this.flying ? 0.55 : 0.9);
    // 하늘 유닛은 그림과 체력 바를 위로 띄운다 (발밑 고리는 땅에 남아 그림자 역할)
    this.lift = this.flying ? (this.look.lift || 1.2) * r : 0;
    this.sprite.y -= this.lift;
    this.base.setAlpha(this.flying ? 0.65 : 1); // 하늘 유닛의 발밑 고리는 그림자처럼 옅게
    this.spriteBaseY = this.sprite.y;
    this.baseScale = this.sprite.scaleX;
    this.baseRingScale = this.base.scaleX;
    this.halfH = this.sprite.displayHeight / 2; // 납작해질 때 발이 땅에서 뜨지 않게 쓰는 값

    this.barW = Math.max(36, r * 2);
    const barY = this.look.hpBarY * r - this.lift;
    this.hpBg.setPosition(-this.barW / 2, barY).setSize(this.barW, 9);
    this.hpFill.setPosition(-this.barW / 2 + 1.5, barY).setSize(this.barW - 3, 5);
    this.shBar.setPosition(-this.barW / 2 + 1.5, barY - 6).setSize(this.barW - 3, 4);
    this.tierText.setPosition(0, barY - 16).setText(this.tier > 1 ? '★'.repeat(this.tier) : '');
    this.refreshBar();
    this.renderPose();
  }

  refreshBar() {
    this.hpFill.setScale(Math.max(0, this.hp / this.maxHp), 1);
    const sh = this.shieldMax > 0 && this.shieldHp > 0;
    this.shBar.setVisible(sh);
    if (sh) this.shBar.setScale(this.shieldHp / this.shieldMax, 1);
  }

  // 지금 이동 속도 (돌격·느려짐 반영)
  get moveSpeed() {
    let v = this.charging ? this.def.charge.speed : this.def.speed;
    if (this.slowT > 0) v *= 1 - this.slowPct;
    return v;
  }

  // 느려지게 하기 (서리 마법사의 얼음 조각에 맞음)
  applySlow(pct, sec) {
    if (!this.alive) return;
    this.slowPct = Math.max(this.slowT > 0 ? this.slowPct : 0, pct);
    this.slowT = Math.max(this.slowT, sec);
    this.charging = false;
    this.walkRun = 0;
  }

  get isRanged() {
    return !!this.def.projectile;
  }

  // 하늘 유닛을 때릴 수 있나: hitsAir 를 따로 정하지 않았으면 원거리 유닛만 가능
  get hitsAir() {
    return this.def.hitsAir !== undefined ? !!this.def.hitsAir : this.isRanged;
  }

  canTarget(other) {
    return !other.flying || this.hitsAir;
  }

  // 화살·포탄이 노리는 지점의 y (하늘 유닛은 띄운 높이)
  get aimY() {
    return this.y - this.lift;
  }

  // 가장 가까운 적 (탑 3개 + 유닛). 탑만 공격하는 유닛(거인)은 가장 가까운 탑만.
  findTarget() {
    const enemyTeam = this.team === 'player' ? 'enemy' : 'player';
    let best = null;
    let bestD = Infinity;
    for (const t of this.scene.towers[enemyTeam]) {
      if (!t.alive) continue;
      const d = this.edgeDist(t);
      if (d < bestD) { best = t; bestD = d; }
    }
    if (this.def.targets === 'tower') return best;
    for (const u of this.scene.units) {
      if (!u.alive || u.team === this.team) continue;
      if (!this.canTarget(u)) continue; // 근접 유닛은 하늘 유닛을 건너뛰고 다음 적이나 탑으로 간다
      const d = this.edgeDist(u);
      if (d < bestD) {
        best = u;
        bestD = d;
      }
    }
    return best;
  }

  edgeDist(other) {
    return Phaser.Math.Distance.Between(this.x, this.y, other.x, other.y) - this.radius - other.radius;
  }

  update(dt) {
    if (!this.alive) return;
    const moved = this.step(dt);
    this.animate(dt, moved);
  }

  // 전투 계산 한 걸음. 움직였으면 true.
  step(dt) {
    const slowF = this.slowT > 0 ? 1 - this.slowPct : 1;
    if (this.slowT > 0) this.slowT = Math.max(0, this.slowT - dt);
    // 회오리 바람에 잡혀 멈춤 (주문이 없는 판에서는 늘 0 → 계산이 예전과 같다)
    if (this.stunT > 0) {
      this.stunT = Math.max(0, this.stunT - dt);
      this.walkRun = 0;
      this.charging = false;
      return false;
    }
    if (this.attackTimer > 0) this.attackTimer -= dt * slowF; // 느려지면 공격도 느리게
    // 치유사: every 초마다 둘레 아군 회복 (나온 직후에도 시계는 돈다)
    if (this.def.heal) {
      this.healTimer -= dt;
      if (this.healTimer <= 0) {
        this.healTimer += this.def.heal.every;
        this.scene.healAround(this);
      }
    }
    if (this.deployTimer > 0) {
      this.deployTimer -= dt;
      return false;
    }

    this.target = this.findTarget();
    if (!this.target) return false;

    const d = this.edgeDist(this.target);
    if (d > this.def.range) {
      // 다가가기 (땅 유닛이 강 건너 표적에게 갈 때는 가까운 다리부터)
      const way = this.flying ? null : this.bridgeWaypoint(this.target);
      const tx = way ? way.x : this.target.x;
      const ty = way ? way.y : this.target.y;
      // 망치 돌격병: 쉬지 않고 after 초 걸으면 돌격(빨라짐)
      if (this.def.charge && !this.charging) {
        this.walkRun += dt;
        if (this.walkRun >= this.def.charge.after && this.slowT <= 0) { this.charging = true; this.scene.netEvent('c', this); this.chargeFx(); }
      }
      const speed = this.moveSpeed;
      const step = way ? speed * dt : Math.min(speed * dt, d - this.def.range + 1);
      const ang = Phaser.Math.Angle.Between(this.x, this.y, tx, ty);
      this.x += Math.cos(ang) * step;
      this.y += Math.sin(ang) * step;
      return true;
    }
    // 멈춰 섰다 (공격 거리): 돌격 걷기는 끊긴다 (돌격 중이면 첫 타격까지 유지)
    if (!this.charging) this.walkRun = 0;
    if (this.attackTimer <= 0) {
      this.attackTimer = this.def.attackInterval;
      this.attack(this.target);
    }
    return false;
  }

  // 강을 건너야 하면 들를 지점 (없으면 null). 강은 다리 2개로만 건넌다 (CONFIG.LAYOUT.BRIDGES)
  //   다리 앞에 서 있지 않으면 → 가까운 다리 입구로, 다리 폭 안에 들어왔으면 → 다리를 따라 곧장 건너편으로
  bridgeWaypoint(target) {
    const L = CONFIG.LAYOUT;
    const R = L.RIVER_Y;
    const side = this.y < R ? -1 : 1;           // 내가 강의 어느 쪽에 있나 (-1 위쪽)
    const tSide = target.y < R ? -1 : 1;
    const inRiver = Math.abs(this.y - R) < L.RIVER_HALF + this.radius;
    if (side === tSide && !inRiver) return null;
    // 가장 가까운 다리 (표적 쪽으로 가는 길이 짧은 다리)
    let bx = L.BRIDGES[0];
    let best = Infinity;
    for (const x of L.BRIDGES) {
      const c = Math.abs(this.x - x) + Math.abs(target.x - x) * 0.5;
      if (c < best) { best = c; bx = x; }
    }
    const half = L.BRIDGE_HALF - this.radius * 0.6;
    const onLine = Math.abs(this.x - bx) <= Math.max(6, half);
    const exitY = R + tSide * (L.RIVER_HALF + this.radius + 6);
    if (onLine) {
      // 다리 위: 다리 폭 안에서 건너편으로 (가로는 다리 가운데 쪽으로 살짝)
      if (side !== tSide || inRiver) return { x: this.x + Phaser.Math.Clamp(bx - this.x, -half, half) * 0.5, y: exitY + tSide * 4 };
      return null;
    }
    // 다리 입구로 (내 쪽 강가)
    const mySide = inRiver ? side : side;
    return { x: bx, y: R + mySide * (L.RIVER_HALF + this.radius + 4) };
  }

  // ================= 모양 (판정과 상관없음). 친구 대결의 상대 폰은 계산 없이 이것만 쓴다 =================

  // 매 프레임: 서 있기(숨쉬기)·걷기·날갯짓. moving = 이번 프레임에 자리가 바뀌었나
  animate(dt, moving) {
    if (!this.alive) return;
    // 하늘 유닛은 땅 유닛보다 항상 위에 그린다
    this.container.setDepth(this.flying ? 1000 + this.y : this.y);
    const p = this.pose;
    const m = this.motion;
    const r = this.radius;
    const off = this.beat * Math.PI * 2;
    this.clock += dt;
    this.walkMix = approach(this.walkMix, moving ? 1 : 0, dt * 8); // 걷기 ↔ 서 있기를 부드럽게
    const w = this.walkMix;
    if (moving) this.walkT += dt * m.rate;
    // 가는 방향(화면 기준 왼쪽·오른쪽)으로 기울기: 둥실·날갯짓 유닛
    const vx = dt > 0 ? (this.x - this.lastX) / dt : 0;
    this.lastX = this.x;
    this.lean = approach(this.lean, moving ? Phaser.Math.Clamp(vx / (this.def.speed || 1), -1, 1) * m.tilt : 0, dt * 40);

    // 서 있을 때 숨쉬기 (1.5초 주기, 유닛마다 박자가 다름)
    const breath = Math.sin(this.clock * (Math.PI * 2 / 1.5) + off) * (1 - w);
    let bob = 0;
    let sx = 1 - breath * 0.01;
    let sy = 1 + breath * 0.02;
    let tilt = 0;

    if (m.gait === 'hop' || m.gait === 'stomp') {
      const c = Math.sin(this.walkT + off);
      const a = Math.abs(c);
      bob -= a * r * m.bob * w;
      const contact = Math.max(0, 1 - a / 0.35) * w; // 발이 땅에 닿는 순간 납작
      sy -= (1 - m.squash) * contact;
      sx += (1 - m.squash) * 0.6 * contact;
      tilt += c * m.tilt * w; // 걸음마다 좌우로
      if (m.gait === 'stomp' && moving) {
        const n = Math.floor((this.walkT + off) / Math.PI);
        if (this.lastStep !== null && n !== this.lastStep) this.scene.stepDust(this.x, this.y + r * 0.55, r);
        this.lastStep = n;
      }
    } else if (m.gait === 'float') {
      // 늘 살짝 떠 있고, 천천히 오르내린다. 걸을 때도 튀지 않고 미끄러진다
      bob -= r * (0.1 + Math.sin(this.clock * m.rate + off) * m.bob);
      tilt += this.lean;
    } else if (m.gait === 'fly') {
      this.flapT += dt * (moving ? m.rate * 1.15 : m.rate);
      const f = Math.sin(this.flapT + off);
      bob += f * r * m.bob;
      sy += Math.sin((this.flapT + off) * 2) * 0.03; // 날개를 칠 때마다 몸이 살짝 늘었다 줄었다
      sx -= Math.sin((this.flapT + off) * 2) * 0.015;
      tilt += this.lean;
    }
    // 회오리에 잡혀 멈춘 동안: 어질어질 흔들림 + 머리 위 별 (친구 폰은 상태 비트 8)
    const stunned = this.stunT > 0 || !!(this.netSt & 8);
    if (stunned) tilt += Math.sin(this.clock * 16 + off) * 9;
    this.stunLook(stunned);
    p.bob = bob;
    p.sx = sx;
    p.sy = sy;
    p.tilt = tilt;

    // 맞았을 때: 0.06초 동안 자기 탑 쪽으로 밀렸다가 0.12초에 돌아옴, 체력 바는 좌우로 두 번 흔들림
    if (this.hitT >= 0) {
      this.hitT += dt;
      const t = this.hitT;
      p.hitY = t < 0.06 ? this.hitAmp * Math.sin((t / 0.06) * Math.PI / 2) : t < 0.18 ? this.hitAmp * (1 - (t - 0.06) / 0.12) : 0;
      p.barX = t < 0.14 ? Math.sin((t / 0.07) * Math.PI * 2) * (Math.abs(this.hitAmp) > this.radius * 0.15 ? 3 : 2) : 0;
      if (t >= 0.18) this.hitT = -1;
    }
    // 느려짐: 하늘색으로 (친구 폰은 상태 비트로)
    const slowed = this.slowT > 0 || !!(this.netSt & 2);
    if (slowed) { if (!this.sprite.tintFill) this.sprite.setTint(0xa8dcff); }
    else if (this.slowLook) this.sprite.clearTint();
    this.slowLook = slowed;
    this.renderPose();
  }

  // 멈춤 표시 (머리 위에 도는 별). 처음 멈출 때 만든다
  stunLook(on) {
    if (!on && !this.stunIcon) return;
    if (!this.stunIcon) {
      this.stunIcon = this.scene.add.text(0, 0, '💫', { fontSize: '26px', padding: { x: 6, y: 6 } }).setOrigin(0.5);
      this.container.add(this.stunIcon);
    }
    this.stunIcon.setVisible(on);
    if (on) {
      this.stunIcon.setPosition(0, this.spriteBaseY - this.halfH - 14);
      this.stunIcon.setAngle(this.clock * 240);
    }
  }

  // 자세 층을 모두 더해 그림에 적용한다 (그림을 움직이는 곳은 여기 한 곳)
  renderPose() {
    const s = this.sprite;
    if (!s || !s.active) return;
    const p = this.pose;
    const sy = p.sy * p.ay;
    s.x = p.lungeX + p.recoilX;
    s.y = this.spriteBaseY + p.bob + p.lungeY + p.recoilY + p.hitY + p.drop + (1 - sy) * this.halfH; // 납작해져도 발은 땅에
    s.setScale(this.baseScale * p.sx * p.ax, this.baseScale * sy);
    s.setAngle(p.tilt + p.spin + p.fall);
    // 테두리 빛: 같은 자세로, 그림보다 조금 크게 · 왼쪽 위로 비켜서 (그림 뒤라 가장자리만 밝게 보인다)
    const rim = this.rim;
    if (rim && rim.active) {
      rim.setPosition(s.x - this.radius * 0.05, s.y - this.radius * 0.06);
      rim.setScale(s.scaleX * 1.045, s.scaleY * 1.045);
      rim.setAngle(s.angle);
      rim.setAlpha(s.alpha * 0.55);
      rim.setVisible(s.visible);
    }
    this.hpBg.x = -this.barW / 2 + p.barX;
    this.hpFill.x = -this.barW / 2 + 1.5 + p.barX;
  }

  // pose 값을 바꾸는 트윈 (그림이 화면에 남아 있는 동안 매 단계 다시 그린다)
  poseTween(cfg) {
    return this.scene.tweens.add({ targets: this.pose, ...cfg, onUpdate: () => this.renderPose() });
  }

  // 소환: 위에서 떨어져 → 땅에 닿으며 납작 → 통 튀어 제자리. 발밑 마법진이 펴지고, 착지 직전 팀 색 빛기둥.
  // 0.5초 대기(deployTimer) 안에 끝나서 판정에는 영향이 없다.
  spawnFx() {
    const s = this.scene;
    const p = this.pose;
    const fall = 220;
    p.drop = -80 - this.lift * 0.3;
    this.poseTween({ drop: 0, duration: fall, ease: 'Quad.easeIn' });
    this.poseTween({
      ay: 0.7, ax: 1.22, delay: fall, duration: 60, ease: 'Quad.easeOut',
      onComplete: () => this.poseTween({ ay: 1, ax: 1, duration: 200, ease: 'Back.easeOut' }),
    });
    // 발밑 마법진이 0 에서 펴짐
    this.base.setScale(0);
    s.tweens.add({ targets: this.base, scale: this.baseRingScale, duration: 260, ease: 'Back.easeOut' });
    // 체력 바·별은 착지할 때 나타남
    [this.hpBg, this.hpFill, this.tierText].forEach((o) => o.setAlpha(0));
    s.tweens.add({ targets: [this.hpBg, this.hpFill, this.tierText], alpha: 1, delay: fall, duration: 140 });
    // 팀 색 빛기둥 (착지 직전 0.15초)
    const beam = s.add.image(0, -this.lift, 'fx_beam').setOrigin(0.5, 1).setTint(CONFIG.COLORS[this.team]).setAlpha(0);
    beam.setDisplaySize(this.radius * 1.6, 150 + this.lift);
    beam.setBlendMode(Phaser.BlendModes.ADD);
    this.container.addAt(beam, 1);
    s.tweens.add({
      targets: beam, alpha: 0.85, delay: fall - 150, duration: 90,
      onComplete: () => s.tweens.add({ targets: beam, alpha: 0, scaleX: beam.scaleX * 0.3, duration: 160, onComplete: () => beam.destroy() }),
    });
    this.renderPose();
  }

  attack(target) {
    if (this.isRanged) {
      this.scene.fireProjectile(this, target, this.def.projectile, this.damage, this.def.projectileSpeed || 600,
        this.x, this.y + this.look.shootY * this.artR - this.lift, this.def.splash || 0);
      this.attackFx(target);
    } else {
      let dmg = this.damage;
      if (this.charging) {               // 돌격 중 첫 타격은 mult 배
        dmg = Math.round(dmg * this.def.charge.mult);
        this.charging = false;
        this.walkRun = 0;
      }
      this.attackFx(target);
      if (this.def.splash) this.scene.meleeSplash(this, target, dmg); // 바위 거북: 맞은 자리 둘레 땅의 적 모두
      else target.takeDamage(dmg, this);
      this.scene.netEvent('a', this, target);
    }
  }

  // 돌격 시작 모양: 빨간 번쩍 + 먼지 (친구 폰도 같은 함수)
  chargeFx() {
    if (!this.alive) return;
    const s = this.sprite;
    s.setTint(0xff8a6a);
    this.scene.time.delayedCall(220, () => { if (s.active && this.alive) s.clearTint(); });
    this.scene.stepDust(this.x, this.y + this.radius * 0.5, this.radius * 1.2);
  }

  // 공격 모양과 소리. 준비 동작(뒤로 빼기)은 넣지 않는다: 친구 폰은 공격하는 순간에야 알게 되므로 두 폰이 같게 보이려면.
  attackFx(target) {
    const r = this.radius;
    const ang = Phaser.Math.Angle.Between(this.x, this.y, target.x, target.y);
    const cx = Math.cos(ang);
    const cy = Math.sin(ang);
    const kind = this.motion.attack;
    this.scene.tweens.killTweensOf(this.pose); // 앞 동작이 남아 있으면 끊고 새로
    const p = this.pose;
    Object.assign(p, { lungeX: 0, lungeY: 0, recoilX: 0, recoilY: 0, ax: 1, ay: 1, spin: 0, drop: 0 });

    if (kind === 'shoot') {
      // 활: 뒤로 살짝 반동 + 납작
      this.poseTween({ recoilX: -cx * r * 0.15, recoilY: -cy * r * 0.15, ay: 0.88, ax: 1.06, duration: 70, yoyo: true, ease: 'Quad.easeOut' });
      return;
    }
    if (kind === 'cast') {
      // 마법사: 몸이 주황빛으로 번쩍 + 크기 맥박
      this.poseTween({ ax: 1.14, ay: 1.14, duration: 90, yoyo: true, ease: 'Sine.easeOut' });
      const s = this.sprite;
      s.setTint(this.motion.castTint || 0xffb35c);
      this.scene.time.delayedCall(160, () => { if (s.active && this.alive) s.clearTint(); });
      return;
    }
    if (kind === 'slam') {
      // 거인: 위로 늘어났다가 쾅 내려찍기 + 먼지
      this.scene.tweens.chain({
        targets: p,
        tweens: [
          { ay: 1.15, ax: 0.92, lungeY: -r * 0.1, duration: 90, ease: 'Quad.easeOut', onUpdate: () => this.renderPose() },
          {
            ay: 0.85, ax: 1.14, lungeX: cx * r * 0.25, lungeY: cy * r * 0.25, duration: 70, ease: 'Quad.easeIn', onUpdate: () => this.renderPose(),
            onComplete: () => { if (this.alive) this.scene.stepDust(this.x + cx * r * 0.6, this.y + r * 0.4, r * 1.3); },
          },
          { ay: 1, ax: 1, lungeX: 0, lungeY: 0, duration: 160, ease: 'Back.easeOut', onUpdate: () => this.renderPose() },
        ],
      });
    } else {
      // 근접: 상대 쪽으로 돌진 + 앞으로 기울기 + 늘어남, 80ms 뒤 되돌아옴
      const lean = Math.abs(cx) > 0.2 ? Math.sign(cx) * 10 : 0;
      this.poseTween({ lungeX: cx * r * 0.5, lungeY: cy * r * 0.5, spin: lean, ax: 0.93, ay: 1.08, duration: 80, yoyo: true, ease: 'Quad.easeOut' });
    }
    // 거인은 쿵, 나머지 근접 유닛은 칼 소리
    SOUND.play(this.scene, this.def.targets === 'tower' ? 'deploy_giant' : 'sword_hit', this.team === 'enemy' ? 0.8 : 1);
    if (this.def.targets === 'tower') this.scene.impact(0.006, 120); // 거인이 탑을 치면 화면이 쿵
  }

  takeDamage(amount) {
    if (!this.alive) return;
    let left = amount;
    if (this.shieldHp > 0) {             // 방패가 먼저 받는다
      const a = Math.min(this.shieldHp, left);
      this.shieldHp -= a;
      left -= a;
      if (this.shieldHp <= 0) this.shieldBreakFx();
    }
    this.hp -= left;
    this.scene.netEvent('h', this, amount);
    this.hitFx(amount);
    this.refreshBar();
    if (this.hp <= 0) this.die();
  }

  // 방패가 깨질 때: 하늘색 반짝 (친구 폰도 같은 함수)
  shieldBreakFx() {
    const s = this.scene;
    if (!this.alive) return;
    s.ring(this.x, this.y - this.radius, 0x8fe3ff, this.radius, this.radius * 3.2, 320, 2500);
    s.flash(this.sprite);
  }

  // 맞았을 때 모양: 피해 숫자, 하얗게 번쩍, 자기 탑 쪽으로 살짝 밀림, 체력 바 흔들림
  // (친구 폰의 피해 소식에는 때린 쪽 정보가 없어서, 밀리는 방향은 "자기 탑 쪽"으로 정한다 → 두 폰이 같게 보임)
  hitFx(amount) {
    this.scene.showDamage(this.x, this.y - this.radius - this.lift, amount, this.team);
    this.scene.flash(this.sprite);
    if (!this.alive) return;
    const big = amount >= 90;
    this.hitAmp = (this.team === 'player' ? 1 : -1) * this.radius * (big ? 0.2 : 0.12);
    this.hitT = 0; // 움직임은 animate 가 매 프레임 계산
  }

  canMergeWith(other) {
    return this.alive && other.alive &&
      this !== other &&
      this.team === other.team &&
      this.key === other.key &&
      this.tier === other.tier &&
      this.tier < CONFIG.MERGE.MAX_TIER &&
      !this.def.noMerge &&           // 정찰대처럼 여러 마리가 나오는 유닛은 합체하지 않음
      !(this.stunT > 0) && !(other.stunT > 0); // 회오리에 끌려와 붙은 유닛끼리는 합체하지 않음
  }

  // other 를 흡수해서 한 단계 위 유닛이 된다.
  absorb(other) {
    const frac = (this.hp / this.maxHp + other.hp / other.maxHp) / 2;
    const sfrac = this.shieldMax > 0 ? (this.shieldHp / this.shieldMax + other.shieldHp / Math.max(1, other.shieldMax)) / 2 : 1;
    this.x = (this.x + other.x) / 2;
    this.y = (this.y + other.y) / 2;
    other.remove();
    this.tier += 1;
    this.applyTier(frac, sfrac);
    this.deployTimer = Math.max(this.deployTimer, 0.25);
    this.mergePose();
  }

  // 합체 모양: 크기 튕김 + 하얀 번쩍 + 한 바퀴 회전 (친구 폰도 같은 함수)
  mergePose() {
    const s = this.scene;
    this.container.setScale(0.6);
    s.tweens.add({ targets: this.container, scale: 1, duration: 320, ease: 'Back.easeOut' });
    s.tweens.killTweensOf(this.pose);
    Object.assign(this.pose, { lungeX: 0, lungeY: 0, recoilX: 0, recoilY: 0, ax: 1, ay: 1, drop: 0, spin: 0 });
    this.poseTween({ spin: 360, duration: 380, ease: 'Cubic.easeOut', onComplete: () => { this.pose.spin = 0; this.renderPose(); } });
    s.flash(this.sprite);
    const glow = s.add.image(0, this.spriteBaseY, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xfff3b0);
    glow.setDisplaySize(this.radius * 4, this.radius * 4);
    this.container.addAt(glow, 1);
    s.tweens.add({ targets: glow, alpha: 0, scale: glow.scale * 1.6, duration: 380, ease: 'Cubic.easeOut', onComplete: () => glow.destroy() });
  }

  // 쓰러짐: alive 는 바로 false (판정에서 빠짐). 그림만 0.6초 남아 쓰러지는 모양을 보여 준 뒤 지운다.
  die() {
    this.alive = false;
    this.scene.netEvent('d', this);
    // 바위 거북: 쓰러진 자리에 아기 거북 (계산하는 폰만. 친구 폰은 방장이 보낸 상태로 나타난다)
    if (this.def.deathSpawn && this.scene.mode !== 'guest' && this.scene.spawnTokens) this.scene.spawnTokens(this);
    SOUND.play(this.scene, 'unit_die');
    this.scene.puff(this.x, this.y, this.def.color || 0xffffff);
    this.deathFx();
  }

  deathFx() {
    const s = this.scene;
    const r = this.radius;
    s.tweens.killTweensOf(this.pose);
    const p = this.pose;
    Object.assign(p, { lungeX: 0, lungeY: 0, recoilX: 0, recoilY: 0, ax: 1, ay: 1, drop: 0, spin: 0, hitY: 0, barX: 0 });
    this.hitT = -1;
    this.sprite.clearTint();
    [this.hpBg, this.hpFill, this.tierText].forEach((o) => o.setVisible(false));
    // 쓰러진 그림은 바닥에: 그 자리에 새 유닛이 와도 새 유닛이 위에 보이게
    this.container.setDepth(this.y - 60);
    const side = this.team === 'player' ? 1 : -1; // 편마다 쓰러지는 쪽 (친구 폰은 화면이 뒤집혀 있어 거울처럼 같게 보인다)
    if (this.flying) {
      // 하늘 유닛: 빙글 돌며 땅으로 떨어진 뒤 흐려짐
      this.poseTween({ spin: side * 300, drop: this.lift, bob: 0, ay: 0.8, duration: 380, ease: 'Quad.easeIn' });
      s.tweens.add({ targets: this.base, alpha: 0, duration: 380 });
    } else {
      // 땅 유닛: 옆으로 80° 쓰러지며 자기 탑 쪽으로 살짝 밀리고 땅에 내려앉음
      this.poseTween({ fall: side * 80, recoilY: side * r * 0.3, drop: r * 0.3, bob: 0, duration: 260, ease: 'Quad.easeIn' });
      s.tweens.add({ targets: this.base, alpha: 0, duration: 400 });
    }
    s.tweens.add({ targets: this.sprite, alpha: 0, delay: 200, duration: 400, onUpdate: () => this.renderPose() });
    s.tweens.add({ targets: this.shadow, alpha: 0, duration: 400 });
    // 팀 색 작은 빛이 위로 올라가며 사라짐
    const soul = s.add.image(0, this.spriteBaseY, 'fx_glow').setTint(CONFIG.COLORS[this.team]).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    soul.setDisplaySize(r * 1.2, r * 1.2);
    this.container.add(soul);
    s.tweens.add({ targets: soul, alpha: 0.9, duration: 120, delay: 120 });
    s.tweens.add({ targets: soul, y: this.spriteBaseY - r * 2.6, scale: soul.scale * 0.5, delay: 120, duration: 480, ease: 'Sine.easeOut' });
    s.tweens.add({ targets: soul, alpha: 0, delay: 360, duration: 240 });
    s.time.delayedCall(620, () => this.destroyView());
  }

  destroyView() {
    if (this.scene && this.scene.tweens) this.scene.tweens.killTweensOf(this.pose);
    if (this.container.scene) this.container.destroy();
  }

  // 연출 없이 바로 없앤다 (합체 때)
  remove() {
    this.alive = false;
    this.destroyView();
  }
}
