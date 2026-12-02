// 탑: 가까이 온 적 유닛을 자동으로 쏘고, 체력이 0이 되면 무너진다.
//   kind 'main' 본진 탑 (가운데, 크게). 잠들어 있다가(공격 안 함) 자기가 맞거나 같은 편 날개 탑이 깨지면 깨어난다.
//   kind 'wing' 날개 탑 (양옆). 처음부터 공격한다.
//   idx  0 = 본진, 1 = 왼쪽 날개, 2 = 오른쪽 날개 (CONFIG.LAYOUT.TOWERS 순서)
class Tower {
  constructor(scene, team, idx, spec) {
    this.scene = scene;
    this.team = team;
    this.idx = idx;
    this.kind = spec.kind;
    this.x = spec.x;
    this.y = spec.y;
    this.isTower = true;
    const c = CONFIG.TOWER[this.kind];
    this.stats = c;
    // radius 는 판정용 크기(유닛이 파고들지 않는 범위, 사거리 계산). 보이는 그림 크기는 art.js 배치표 × SCALE
    this.radius = c.RADIUS;
    this.maxHp = c.HP;
    this.hp = this.maxHp;
    this.cooldown = 0.5;
    this.awake = this.kind !== 'main';

    // 그림 배치값 (art.js 의 PLACEMENT 표, 탑 중심 기준 픽셀 → 탑 크기 배율을 곱해서 쓴다)
    //   RR-13: 그림은 본진/날개 × 팀 (tower_main_player 등) + 탑 위 병사.
    //   판정에 쓰이는 shootY(포탄 출발)·hitY(조준)는 옛 표(tower_player / tower_enemy) 값을 그대로 쓴다.
    const k = c.SCALE;
    this.k = k;
    this.artKey = `tower_${this.kind}_${team}`;
    const rule = ART.placement('tower_' + team);
    const art = ART.placement(this.artKey);
    const base = { ...rule, ...art, shootY: rule.shootY, hitY: rule.hitY };
    this.look = {};
    for (const [n, v] of Object.entries(base)) this.look[n] = typeof v === 'number' && n !== 'width' ? v * k : v;
    const x = this.x;
    const y = this.y;
    // 단계 C(코드로 입체감): 탑 발밑 그림자 (바위 받침 아래)
    this.shadow = scene.add.image(x + 4 * k, y + this.look.shadowY, 'fx_shadow').setDisplaySize(120 * k, 34 * k).setAlpha(0.7).setDepth(y - 1);
    this.sprite = ART.place(scene.add.image(x, y, this.artKey), this.artKey, k, y);
    this.sprite.setDepth(y);
    // 탑 위 병사 (연출만): 쏠 때 쇠뇌를 당기는 동작, 본진이 잠든 동안 꾸벅꾸벅
    this.soldier = scene.add.image(x + this.look.soldierX, y + this.look.soldierY, 'tower_soldier').setOrigin(0.5, 1);
    ART.fitHeight(this.soldier, this.look.soldierH);
    this.soldierScale = this.soldier.scaleX;
    this.soldier.setDepth(y + 0.5);
    this.soldierFace = team === 'player' ? 1 : -1; // 처음 바라보는 쪽: 쇠뇌 끝이 강 쪽 가운데를 향하게
    if (this.x > CONFIG.WIDTH / 2) this.soldierFace = -1;
    else if (this.x < CONFIG.WIDTH / 2) this.soldierFace = 1;
    this.soldier.setFlipX(this.soldierFace < 0);
    this.dozeTween = null;

    // 체력 바 (내 탑은 위, 상대 탑은 경기장 쪽인 아래 — 배치표에서 정함)
    const barY = y + this.look.hpBarY;
    const textY = barY + this.look.hpTextY;
    this.barW = this.kind === 'main' ? 132 : 104;
    this.hpBg = scene.add.rectangle(x - this.barW / 2, barY, this.barW, 16, 0x1d1f33).setOrigin(0, 0.5).setDepth(2000);
    this.hpFill = scene.add.rectangle(x - this.barW / 2 + 2, barY, this.barW - 4, 10, CONFIG.COLORS[team]).setOrigin(0, 0.5).setDepth(2001);
    this.hpText = scene.add.text(x, textY, String(this.hp), {
      fontFamily: CONFIG.FONT, fontSize: this.kind === 'main' ? '22px' : '19px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(2001);
    // 본진 탑이 잠든 동안: 병사 머리 옆에 "Zz", 병사는 고개를 숙이고 꾸벅꾸벅
    this.sleepText = null;
    if (!this.awake) {
      this.sleepText = scene.add.text(x + this.look.zzX, y + this.look.zzY, 'Zz', {
        fontFamily: CONFIG.FONT, fontSize: '28px', fontStyle: 'bold', color: '#cfe3ff', stroke: '#1d1f33', strokeThickness: 5,
      }).setOrigin(0.5).setDepth(2002);
      scene.tweens.add({ targets: this.sleepText, y: this.sleepText.y - 10, alpha: 0.55, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.soldier.setAngle(-10 * this.soldierFace).setTint(0xc8cbe0);
      this.dozeTween = scene.tweens.add({ targets: this.soldier, scaleY: this.soldierScale * 0.94, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  // 병사 쇠뇌 끝 (화살 그림이 나가는 곳). 연출만 — 판정의 포탄은 shootY 에서 나간다
  muzzle() {
    const s = this.soldier;
    return { x: s.x + this.soldierFace * s.displayWidth * 0.42, y: s.y - s.displayHeight * 0.42 };
  }

  // 쏠 때 병사 동작 (연출만): 표적 쪽을 보고, 뒤로 살짝 밀렸다가 돌아온다
  onShoot(target) {
    const s = this.soldier;
    if (!s || !s.active || !this.alive) return;
    const face = target.x < this.x - 4 ? -1 : target.x > this.x + 4 ? 1 : this.soldierFace;
    this.soldierFace = face;
    s.setFlipX(face < 0);
    const x0 = this.x + this.look.soldierX;
    this.scene.tweens.killTweensOf(s);
    s.x = x0;
    s.setScale(this.soldierScale);
    this.scene.tweens.add({ targets: s, x: x0 - face * 4, scaleY: this.soldierScale * 0.9, duration: 70, yoyo: true, ease: 'Quad.easeOut' });
  }

  get alive() {
    return this.hp > 0;
  }

  // 적의 화살·포탄이 노리는 지점의 y
  get aimY() {
    return this.y + this.look.hitY;
  }

  // 깨어나기 (본진 탑). 친구 대결의 상대 폰도 같은 모양을 쓴다
  wake(fx = true) {
    if (this.awake) return;
    this.awake = true;
    this.cooldown = Math.max(this.cooldown, 0.6);
    if (this.sleepText) {
      const t = this.sleepText;
      this.sleepText = null;
      this.scene.tweens.killTweensOf(t);
      t.destroy();
    }
    // 병사가 벌떡 일어난다
    const s = this.soldier;
    if (s && s.active) {
      this.scene.tweens.killTweensOf(s);
      this.dozeTween = null;
      s.setAngle(0).clearTint().setScale(this.soldierScale);
      const y0 = this.y + this.look.soldierY;
      s.y = y0;
      if (fx) this.scene.tweens.add({ targets: s, y: y0 - 12, duration: 160, yoyo: true, ease: 'Quad.easeOut' });
    }
    if (fx && this.scene.towerWakeFx) this.scene.towerWakeFx(this);
  }

  update(dt) {
    if (!this.alive || !this.awake) return;
    this.cooldown -= dt;
    if (this.cooldown > 0) return;

    // 사거리 안의 가장 가까운 적 유닛
    let best = null;
    let bestD = Infinity;
    for (const u of this.scene.units) {
      if (!u.alive || u.team === this.team) continue;
      const d = Phaser.Math.Distance.Between(this.x, this.y, u.x, u.y) - u.radius;
      if (d <= this.stats.RANGE && d < bestD) {
        best = u;
        bestD = d;
      }
    }
    if (!best) return;
    this.cooldown = this.stats.ATTACK_INTERVAL;
    this.scene.fireProjectile(this, best, 'proj_ball', this.stats.DAMAGE, CONFIG.TOWER.PROJECTILE_SPEED, this.x, this.y + this.look.shootY);
  }

  takeDamage(amount) {
    if (!this.alive) return;
    this.hp = Math.max(0, this.hp - amount);
    this.scene.netEvent('h', this, amount);
    this.hitFx(amount);
    this.refreshBar();
    if (!this.awake) this.wake();
    if (this.hp <= 0) this.scene.onTowerDestroyed(this);
  }

  // 맞았을 때 모양 (피해 숫자, 하얗게 번쩍)
  hitFx(amount) {
    this.scene.showDamage(this.x, this.y + this.look.damageY, amount, this.team);
    this.scene.flash(this.sprite);
  }

  refreshBar() {
    const frac = this.hp / this.maxHp;
    this.hpFill.setScale(frac, 1);
    this.hpText.setText(String(Math.ceil(this.hp)));
  }

  // 무너진 모습으로 바꾼다
  crumble() {
    this.sprite.setTexture('tower_rubble');
    ART.place(this.sprite, 'tower_rubble', this.k, this.y);
    // 병사는 뒤로 넘어지며 사라진다 (연출만)
    const s = this.soldier;
    if (s && s.active) {
      this.scene.tweens.killTweensOf(s);
      this.scene.tweens.add({ targets: s, y: s.y + 40, angle: 70 * this.soldierFace, alpha: 0, duration: 420, ease: 'Quad.easeIn', onComplete: () => s.setVisible(false) });
    }
    this.hpBg.setVisible(false);
    this.hpFill.setVisible(false);
    this.hpText.setVisible(false);
    if (this.sleepText) { this.scene.tweens.killTweensOf(this.sleepText); this.sleepText.destroy(); this.sleepText = null; }
  }
}
