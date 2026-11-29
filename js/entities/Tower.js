// 탑: 가까이 온 적 유닛을 자동으로 쏘고, 체력이 0이 되면 무너진다.
class Tower {
  constructor(scene, team, x, y) {
    this.scene = scene;
    this.team = team;
    this.x = x;
    this.y = y;
    this.isTower = true;
    // radius 는 판정용 크기(유닛이 파고들지 않는 범위, 사거리 계산). 보이는 그림 크기는 art.js 배치표가 정한다.
    this.radius = CONFIG.TOWER.RADIUS;
    this.maxHp = CONFIG.TOWER.HP;
    this.hp = this.maxHp;
    this.cooldown = 0.5;

    // 그림 배치값 (art.js 의 PLACEMENT 표, 탑 중심 기준 픽셀)
    this.look = ART.placement('tower_' + team);
    this.sprite = ART.place(scene.add.image(x, y, 'tower_' + team), 'tower_' + team, 1, y);
    this.sprite.setDepth(y);

    // 체력 바 (내 탑은 위, 상대 탑은 경기장 쪽인 아래 — 배치표에서 정함)
    const barY = y + this.look.hpBarY;
    const textY = barY + this.look.hpTextY;
    this.barW = 130;
    this.hpBg = scene.add.rectangle(x - this.barW / 2, barY, this.barW, 16, 0x1d1f33).setOrigin(0, 0.5).setDepth(2000);
    this.hpFill = scene.add.rectangle(x - this.barW / 2 + 2, barY, this.barW - 4, 10, CONFIG.COLORS[team]).setOrigin(0, 0.5).setDepth(2001);
    this.hpText = scene.add.text(x, textY, String(this.hp), {
      fontFamily: CONFIG.FONT, fontSize: '22px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(2001);
  }

  get alive() {
    return this.hp > 0;
  }

  // 적의 화살·포탄이 노리는 지점의 y
  get aimY() {
    return this.y + this.look.hitY;
  }

  update(dt) {
    if (!this.alive) return;
    this.cooldown -= dt;
    if (this.cooldown > 0) return;

    // 사거리 안의 가장 가까운 적 유닛
    let best = null;
    let bestD = Infinity;
    for (const u of this.scene.units) {
      if (!u.alive || u.team === this.team) continue;
      const d = Phaser.Math.Distance.Between(this.x, this.y, u.x, u.y) - u.radius;
      if (d <= CONFIG.TOWER.RANGE && d < bestD) {
        best = u;
        bestD = d;
      }
    }
    if (!best) return;
    this.cooldown = CONFIG.TOWER.ATTACK_INTERVAL;
    this.scene.fireProjectile(this, best, 'proj_ball', CONFIG.TOWER.DAMAGE, CONFIG.TOWER.PROJECTILE_SPEED, this.x, this.y + this.look.shootY);
  }

  takeDamage(amount) {
    if (!this.alive) return;
    this.hp = Math.max(0, this.hp - amount);
    this.scene.netEvent('h', this, amount);
    this.hitFx(amount);
    this.refreshBar();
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
    ART.place(this.sprite, 'tower_rubble', 1, this.y);
    this.hpBg.setVisible(false);
    this.hpFill.setVisible(false);
    this.hpText.setVisible(false);
  }
}
