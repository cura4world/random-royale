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
    const k = c.SCALE;
    this.k = k;
    const base = ART.placement('tower_' + team);
    this.look = {};
    for (const [n, v] of Object.entries(base)) this.look[n] = typeof v === 'number' && n !== 'width' ? v * k : v;
    const x = this.x;
    const y = this.y;
    // 단계 C(코드로 입체감): 탑 발밑 그림자 (바위 받침 아래)
    this.shadow = scene.add.image(x + 6 * k, y + 92 * k, 'fx_shadow').setDisplaySize(150 * k, 46 * k).setAlpha(0.8).setDepth(y - 1);
    this.sprite = ART.place(scene.add.image(x, y, 'tower_' + team), 'tower_' + team, k, y);
    this.sprite.setDepth(y);

    // 체력 바 (내 탑은 위, 상대 탑은 경기장 쪽인 아래 — 배치표에서 정함)
    const barY = y + this.look.hpBarY;
    const textY = barY + this.look.hpTextY;
    this.barW = this.kind === 'main' ? 132 : 104;
    this.hpBg = scene.add.rectangle(x - this.barW / 2, barY, this.barW, 16, 0x1d1f33).setOrigin(0, 0.5).setDepth(2000);
    this.hpFill = scene.add.rectangle(x - this.barW / 2 + 2, barY, this.barW - 4, 10, CONFIG.COLORS[team]).setOrigin(0, 0.5).setDepth(2001);
    this.hpText = scene.add.text(x, textY, String(this.hp), {
      fontFamily: CONFIG.FONT, fontSize: this.kind === 'main' ? '22px' : '19px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(2001);
    // 본진 탑이 잠든 동안: 탑 위에 "Zz"
    this.sleepText = null;
    if (!this.awake) {
      this.sleepText = scene.add.text(x + 34 * k, y - 90 * k, 'Zz', {
        fontFamily: CONFIG.FONT, fontSize: '28px', fontStyle: 'bold', color: '#cfe3ff', stroke: '#1d1f33', strokeThickness: 5,
      }).setOrigin(0.5).setDepth(2002);
      scene.tweens.add({ targets: this.sleepText, y: this.sleepText.y - 10, alpha: 0.55, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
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
    this.hpBg.setVisible(false);
    this.hpFill.setVisible(false);
    this.hpText.setVisible(false);
    if (this.sleepText) { this.scene.tweens.killTweensOf(this.sleepText); this.sleepText.destroy(); this.sleepText = null; }
  }
}
