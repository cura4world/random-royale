// 컴퓨터 AI (쉬움).
// 에너지가 모이면 무작위로 카드를 내고, 가끔은 다가오는 내 유닛 앞에 맞대응한다.
// 컴퓨터도 플레이어와 똑같은 규칙(에너지, 놓을 수 있는 구역, 합체)을 따른다.
class EnemyAI {
  constructor(scene, deck) {
    this.scene = scene;
    this.deck = deck;
    this.energy = CONFIG.ENERGY_START;
    this.thinkTimer = 1.5;
    this.waitTimer = 2.0;
    this.pickNext();
  }

  pickNext() {
    this.nextKey = Phaser.Utils.Array.GetRandom(this.deck);
    this.reserve = Phaser.Math.Between(0, 2); // 가끔 에너지를 조금 더 모았다가 낸다
  }

  update(dt) {
    this.energy = Math.min(CONFIG.ENERGY_MAX, this.energy + CONFIG.ENERGY_PER_SECOND * dt);
    this.waitTimer -= dt;
    this.thinkTimer -= dt;
    if (this.thinkTimer > 0) return;
    this.thinkTimer = CONFIG.AI.THINK_INTERVAL;
    if (this.waitTimer > 0) return;

    const def = UNITS[this.nextKey];
    if (this.energy < Math.min(CONFIG.ENERGY_MAX, def.cost + this.reserve)) return;

    const pos = this.choosePosition();
    if (this.scene.spawnUnit(this.nextKey, 'enemy', pos.x, pos.y)) {
      this.energy -= def.cost;
      this.waitTimer = CONFIG.AI.MIN_GAP + Math.random() * CONFIG.AI.EXTRA_GAP;
      this.pickNext();
    }
  }

  choosePosition() {
    const z = CONFIG.LAYOUT.ENEMY_ZONE;
    const margin = 40;

    // 내 진영 쪽으로 넘어오는 플레이어 유닛이 있으면 가끔 그 앞에 낸다
    if (Math.random() < CONFIG.AI.REACT_CHANCE) {
      const threats = this.scene.units.filter((u) => u.alive && u.team === 'player' && u.y < CONFIG.LAYOUT.RIVER_Y + 200);
      if (threats.length) {
        const t = threats.reduce((a, b) => (a.y < b.y ? a : b));
        return {
          x: Phaser.Math.Clamp(t.x + Phaser.Math.Between(-60, 60), z.x + margin, z.x + z.w - margin),
          y: Phaser.Math.Clamp(t.y - 150, z.y + margin, z.y + z.h - margin),
        };
      }
    }

    // 아니면 진영 안 아무 곳 (탑 근처 뒤쪽을 조금 더 자주)
    return {
      x: Phaser.Math.Between(z.x + margin, z.x + z.w - margin),
      y: Phaser.Math.Between(z.y + margin, z.y + z.h * 0.7),
    };
  }
}
