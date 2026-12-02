// 게임 시작.
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#14182b',
  scale: {
    mode: Phaser.Scale.FIT,              // 폭 720, 세로는 폰 비율만큼 (js/screen.js) — 비율을 지킨 채 화면에 맞춤
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: CONFIG.WIDTH,
    height: SCREEN.H,
  },
  input: {
    activePointers: 2,
  },
  disableContextMenu: true,
  // 테스트 모드에서는 창이 가려져 있어도 게임이 멈추지 않게 타이머로 돌린다
  fps: CONFIG.DEBUG ? { target: 60, forceSetTimeOut: true } : {},
  scene: [BootScene, TitleScene, HowToScene, LobbyScene, DraftScene, DuelDraftScene, BattleScene, ResultScene],
});

// iOS 사파리: 두 손가락 확대, 더블탭 확대 막기
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 || e.target.tagName === 'CANVAS') e.preventDefault(); }, { passive: false });
let lastTouchEnd = 0;
document.addEventListener('touchend', (e) => {
  const now = Date.now();
  if (now - lastTouchEnd < 300) e.preventDefault();
  lastTouchEnd = now;
}, { passive: false });

// ---------------- 테스트 도우미 (?debug=1 일 때만) ----------------
// 브라우저 콘솔에서 RR.state(), RR.fillEnergy(), RR.skip(30), RR.setSpeed(4) 처럼 쓴다.
if (CONFIG.DEBUG) {
  const battle = () => game.scene.getScene('Battle');
  window.RR = {
    game,
    battle,
    fillEnergy() { battle().energy = CONFIG.ENERGY_MAX; },
    skip(sec) { battle().timeLeft = Math.max(0.1, battle().timeLeft - sec); },
    setSpeed(n) { battle().setSpeed(n); },
    spawn(key, team, x, y) { return !!battle().spawnUnit(key, team, x, y); },
    damageTower(team, amount, idx = 0) { battle().towers[team][idx].takeDamage(amount); },
    // 카드 고르기를 건너뛰고 전투 시작: 고를 때마다 picks[n] 번째(남은 카드 안에서) 카드를 고른다 (await 해서 쓴다)
    async pickDraft(picks = [0, 0, 0, 0]) {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const d = game.scene.getScene('Draft');
      if (!game.scene.isActive('Draft')) {
        game.scene.getScenes(true).forEach((s) => s.scene.stop());
        d.offer = null;
        game.scene.start('Draft');
      }
      for (let i = 0; i < 60 && !(game.scene.isActive('Draft') && d.offer); i++) await wait(50);
      d.busy = false;
      for (let n = 0; d.deck.length < CONFIG.DECK_SIZE && n < 40; n++) {
        const can = d.offerCards.map((c, j) => (d.canTake(c.key) ? j : -1)).filter((j) => j >= 0);
        if (!can.length) break;
        const want = picks[n % picks.length] || 0;
        d.pick(can.includes(want) ? want : can[0], true);
      }
      d.startBattle();
      for (let i = 0; i < 60 && !(game.scene.isActive('Battle') && battle().phase === 'intro'); i++) await wait(50);
      battle().skipIntro(); // 시작 연출(VS·3·2·1)도 건너뜀
      await wait(100);
    },
    skipIntro() { battle().skipIntro(); },
    state() {
      const b = battle();
      return {
        active: game.scene.getScenes(true).map((s) => s.scene.key),
        phase: b.phase,
        timeLeft: +(b.timeLeft || 0).toFixed(1),
        energy: +(b.energy || 0).toFixed(1),
        aiEnergy: b.ai ? +b.ai.energy.toFixed(1) : null,
        towers: b.towers ? { player: b.towers.player.map((t) => Math.ceil(t.hp)), enemy: b.towers.enemy.map((t) => Math.ceil(t.hp)) } : null,
        overtime: !!b.overtime,
        units: (b.units || []).map((u) => ({ key: u.key, team: u.team, tier: u.tier, hp: Math.ceil(u.hp), x: Math.round(u.x), y: Math.round(u.y) })),
        stats: b.stats,
        lastResult: b.lastResult || null,
      };
    },
  };
  console.info('[debug] 테스트 도우미 켜짐: RR.state(), RR.fillEnergy(), RR.skip(초), RR.setSpeed(배속), RR.spawn(종류, 팀, x, y)');
}
