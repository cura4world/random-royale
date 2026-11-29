// 유닛: 가장 가까운 적에게 걸어가서 공격한다. 같은 편·같은 종류·같은 단계끼리 닿으면 합체한다.
class Unit {
  constructor(scene, key, team, x, y, tier = 1) {
    this.scene = scene;
    this.id = Unit.nextId = (Unit.nextId || 0) + 1; // 친구 대결에서 두 폰이 같은 유닛을 가리킬 때 쓰는 번호
    this.key = key;
    this.def = UNITS[key];
    this.team = team;
    this.tier = tier;
    this.alive = true;
    this.flying = !!this.def.flying; // 하늘 유닛: 땅 유닛과 부딪히지 않고, 하늘을 때릴 수 있는 적만 공격 가능
    this.deployTimer = 0.5;          // 막 나온 뒤 잠깐은 움직이지 않음
    this.attackTimer = 0.3;          // 첫 공격까지 준비 시간
    this.target = null;

    this.container = scene.add.container(x, y);
    this.base = scene.add.image(0, 0, 'unit_base_' + team);
    this.sprite = scene.add.image(0, 0, this.def.art);
    this.hpBg = scene.add.rectangle(0, 0, 10, 9, 0x1d1f33).setOrigin(0, 0.5);
    this.hpFill = scene.add.rectangle(0, 0, 10, 5, CONFIG.COLORS[team]).setOrigin(0, 0.5);
    this.tierText = scene.add.text(0, 0, '', {
      fontFamily: CONFIG.FONT, fontSize: '18px', fontStyle: 'bold', color: '#ffe066', stroke: '#1d1f33', strokeThickness: 4,
    }).setOrigin(0.5);
    this.container.add([this.base, this.sprite, this.hpBg, this.hpFill, this.tierText]);

    this.applyTier(1);

    // 등장 연출
    this.container.setScale(0.2);
    scene.tweens.add({ targets: this.container, scale: 1, duration: 260, ease: 'Back.easeOut' });
  }

  get x() { return this.container.x; }
  get y() { return this.container.y; }
  set x(v) { this.container.x = v; }
  set y(v) { this.container.y = v; }

  // 그림 배치값 (art.js 의 PLACEMENT 표). 숫자는 radius 의 배수.
  get look() {
    return ART.placement(this.def.art);
  }

  // 단계(tier)에 맞게 크기·체력·공격력을 다시 계산한다.
  applyTier(hpFrac) {
    const m = CONFIG.MERGE;
    const step = this.tier - 1;
    // radius 는 판정용 몸 크기(부딪힘·사거리·합체). 보이는 그림 크기는 art.js 배치표가 정한다.
    this.radius = this.def.radius * Math.pow(m.SCALE, step);
    this.maxHp = Math.round(this.def.hp * Math.pow(m.POWER, step));
    this.damage = Math.round(this.def.damage * Math.pow(m.POWER, step));
    this.hp = Math.max(1, Math.round(this.maxHp * hpFrac));

    const r = this.radius;
    ART.place(this.sprite, this.def.art, r);
    ART.place(this.base, 'unit_base_' + this.team, r);
    // 하늘 유닛은 그림과 체력 바를 위로 띄운다 (발밑 고리는 땅에 남아 그림자 역할)
    this.lift = this.flying ? (this.look.lift || 1.2) * r : 0;
    this.sprite.y -= this.lift;
    this.base.setAlpha(this.flying ? 0.65 : 1); // 하늘 유닛의 발밑 고리는 그림자처럼 옅게
    this.spriteBaseY = this.sprite.y;

    this.barW = Math.max(36, r * 2);
    const barY = this.look.hpBarY * r - this.lift;
    this.hpBg.setPosition(-this.barW / 2, barY).setSize(this.barW, 9);
    this.hpFill.setPosition(-this.barW / 2 + 1.5, barY).setSize(this.barW - 3, 5);
    this.tierText.setPosition(0, barY - 16).setText(this.tier > 1 ? '★'.repeat(this.tier) : '');
    this.refreshBar();
  }

  refreshBar() {
    this.hpFill.setScale(Math.max(0, this.hp / this.maxHp), 1);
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

  findTarget() {
    const enemyTeam = this.team === 'player' ? 'enemy' : 'player';
    const tower = this.scene.towers[enemyTeam];
    if (this.def.targets === 'tower') return tower.alive ? tower : null;

    let best = tower.alive ? tower : null;
    let bestD = best ? this.edgeDist(best) : Infinity;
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
    this.animateIdle(dt);
    if (this.attackTimer > 0) this.attackTimer -= dt;
    if (this.deployTimer > 0) {
      this.deployTimer -= dt;
      return;
    }

    this.target = this.findTarget();
    if (!this.target) return;

    const d = this.edgeDist(this.target);
    if (d > this.def.range) {
      // 다가가기
      const step = Math.min(this.def.speed * dt, d - this.def.range + 1);
      const ang = Phaser.Math.Angle.Between(this.x, this.y, this.target.x, this.target.y);
      this.x += Math.cos(ang) * step;
      this.y += Math.sin(ang) * step;
      this.animateWalk(dt);
    } else {
      this.sprite.setAngle(0);
      if (this.attackTimer <= 0) {
        this.attackTimer = this.def.attackInterval;
        this.attack(this.target);
      }
    }
  }

  // ---- 움직임 연출 (판정과 상관없는 모양만). 친구 대결의 상대 폰은 계산 없이 이것만 쓴다 ----
  animateIdle(dt) {
    // 하늘 유닛은 땅 유닛보다 항상 위에 그린다
    this.container.setDepth(this.flying ? 1000 + this.y : this.y);
    if (this.flying) {
      // 날갯짓하듯 살짝 위아래로
      this.flapT = (this.flapT || 0) + dt * 6;
      this.sprite.y = this.spriteBaseY + Math.sin(this.flapT) * this.radius * 0.12;
    }
  }

  animateWalk(dt) {
    // 걷는 느낌으로 살짝 흔들기
    this.walkT = (this.walkT || 0) + dt * 10;
    this.sprite.setAngle(Math.sin(this.walkT) * 6);
  }

  attack(target) {
    if (this.isRanged) {
      this.scene.fireProjectile(this, target, this.def.projectile, this.damage, this.def.projectileSpeed || 600,
        this.x, this.y + this.look.shootY * this.radius - this.lift, this.def.splash || 0);
      this.attackFx(target);
    } else {
      this.attackFx(target);
      target.takeDamage(this.damage, this);
      this.scene.netEvent('a', this, target);
    }
  }

  // 공격 모양과 소리 (원거리: 활 쏘는 반동 / 근접: 상대 쪽으로 살짝 찌르기 + 칼 소리)
  attackFx(target) {
    if (this.isRanged) {
      this.scene.tweens.add({ targets: this.sprite, scaleY: this.sprite.scaleY * 0.85, duration: 70, yoyo: true });
      return;
    }
    const ang = Phaser.Math.Angle.Between(this.x, this.y, target.x, target.y);
    const baseY = this.spriteBaseY; // 찌른 뒤 돌아올 원래 그림 위치
    this.scene.tweens.add({
      targets: this.sprite,
      x: Math.cos(ang) * this.radius * 0.5,
      y: baseY + Math.sin(ang) * this.radius * 0.5,
      duration: 80,
      yoyo: true,
      onComplete: () => { if (this.sprite.active) this.sprite.setPosition(0, baseY); },
    });
    // 거인은 쿵, 나머지 근접 유닛은 칼 소리
    SOUND.play(this.scene, this.def.targets === 'tower' ? 'deploy_giant' : 'sword_hit', this.team === 'enemy' ? 0.8 : 1);
    if (this.def.targets === 'tower') this.scene.impact(0.006, 120); // 거인이 탑을 치면 화면이 쿵
  }

  takeDamage(amount) {
    if (!this.alive) return;
    this.hp -= amount;
    this.scene.netEvent('h', this, amount);
    this.hitFx(amount);
    this.refreshBar();
    if (this.hp <= 0) this.die();
  }

  // 맞았을 때 모양 (피해 숫자, 하얗게 번쩍)
  hitFx(amount) {
    this.scene.showDamage(this.x, this.y - this.radius - this.lift, amount, this.team);
    this.scene.flash(this.sprite);
  }

  canMergeWith(other) {
    return this.alive && other.alive &&
      this !== other &&
      this.team === other.team &&
      this.key === other.key &&
      this.tier === other.tier &&
      this.tier < CONFIG.MERGE.MAX_TIER &&
      !this.def.noMerge;             // 정찰대처럼 여러 마리가 나오는 유닛은 합체하지 않음
  }

  // other 를 흡수해서 한 단계 위 유닛이 된다.
  absorb(other) {
    const frac = (this.hp / this.maxHp + other.hp / other.maxHp) / 2;
    this.x = (this.x + other.x) / 2;
    this.y = (this.y + other.y) / 2;
    other.remove();
    this.tier += 1;
    this.applyTier(frac);
    this.deployTimer = Math.max(this.deployTimer, 0.25);
    this.container.setScale(0.6);
    this.scene.tweens.add({ targets: this.container, scale: 1, duration: 320, ease: 'Back.easeOut' });
  }

  die() {
    this.alive = false;
    this.scene.netEvent('d', this);
    SOUND.play(this.scene, 'unit_die');
    this.scene.puff(this.x, this.y, this.def.color || 0xffffff);
    this.scene.tweens.add({
      targets: this.container,
      scale: 0.1,
      alpha: 0,
      duration: 220,
      onComplete: () => this.container.destroy(),
    });
  }

  // 연출 없이 바로 없앤다 (합체 때)
  remove() {
    this.alive = false;
    this.container.destroy();
  }
}
