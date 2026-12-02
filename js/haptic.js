// 진동 (안드로이드 크롬만 된다. 아이폰 Safari 와 PC 는 조용히 건너뛴다).
//   HAPTIC.buzz('deploy')   종류별로 짧게 떨림
//   HAPTIC.toggle()         진동 켜기/끄기 (폰에 기억, 시작 화면 오른쪽 위 버튼)
const HAPTIC = (() => {
  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const supported = typeof navigator.vibrate === 'function' && !isIOS;
  // 종류 → 떨림 길이(ms) 또는 [떨림, 쉼, 떨림 ...]
  const PATTERN = {
    deploy: 14,          // 카드를 놓아 유닛이 나옴
    invalid: [18, 50, 18], // 놓을 수 없는 곳·에너지 부족
    pick: 10,            // 카드 고르기
    merge: 28,           // 내 유닛 합체
    tower: [40, 40, 70], // 탑 무너짐
    win: [30, 60, 30, 60, 60],
  };
  let last = 0;

  function enabled() {
    return supported && SETTINGS.get('vibrate', true);
  }

  function buzz(kind) {
    if (!enabled()) return;
    // 아직 화면을 한 번도 안 눌렀으면 브라우저가 막는다 (콘솔 경고만 남으므로 미리 건너뜀)
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    const now = performance.now();
    if (now - last < 60) return; // 너무 촘촘하게 겹치지 않게
    last = now;
    try { navigator.vibrate(PATTERN[kind] || 12); } catch (e) { /* 진동 못 함 */ }
  }

  function toggle() {
    SETTINGS.set('vibrate', !SETTINGS.get('vibrate', true));
    if (enabled()) buzz('pick');
    return enabled();
  }

  // 진동 켜기/끄기 버튼 (진동이 되는 폰에서만 보인다)
  function addButton(scene, x, y, depth = 3500) {
    if (!supported) return null;
    const icon = () => (SETTINGS.get('vibrate', true) ? '📳' : '📴');
    const t = scene.add.text(x, y, icon(), { fontSize: '36px', padding: { x: 8, y: 6 } }).setOrigin(0.5).setDepth(depth);
    t.setInteractive({ useHandCursor: true });
    t.on('pointerup', () => { toggle(); t.setText(icon()); });
    return t;
  }

  return { buzz, toggle, addButton, enabled, get supported() { return supported; } };
})();
