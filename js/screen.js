// 화면 비율 맞추기: 폭은 늘 720, 세로는 폰 비율만큼 늘린다 (9:16 = 1280 ~ 9:21 = 1680).
//
//   게임의 모든 화면은 예전처럼 720 x 1280 기준(CONFIG.HEIGHT)으로 배치하고, 늘어난 세로는 위아래로 반씩 나눈다.
//   각 화면은 카메라를 위로 올려서(SCREEN.fit) 기준 화면을 가운데 두고, 배경·위 띠·아래 칸만 늘어난 곳까지 넓힌다.
//   그래서 전장 좌표(CONFIG.LAYOUT)와 친구 대결의 좌표 뒤집기는 그대로다 (화면에만 영향).
//
//   SCREEN.H       실제 게임 화면 세로 (1280 이상)
//   SCREEN.TOP     화면 맨 위의 y (기준 화면보다 위면 음수)    SCREEN.BOTTOM  화면 맨 아래의 y
//   SCREEN.SAFE_TOP / SAFE_BOTTOM   노치·상태 표시줄·홈 막대를 피한 y (버튼·글자는 이 안에)
//   SCREEN.EXTRA   안전 영역 안에서 기준(1280)보다 더 생긴 세로
//
//   9:16 보다 넓은 화면(폴드 펼침·태블릿·PC)은 1280 그대로 가운데 두고, 양옆은 흐린 경기장 그림(css)으로 채운다.
//   9:21 보다 긴 화면은 1680 까지만 늘리고 위아래를 같은 그림으로 채운다.
const SCREEN = (() => {
  const W = CONFIG.WIDTH;
  const BASE = CONFIG.HEIGHT;
  const MAX = 1680;
  const S = { H: BASE, TOP: 0, BOTTOM: BASE, SAFE_TOP: 0, SAFE_BOTTOM: BASE, EXTRA: 0, insetTop: 0, insetBottom: 0 };

  // 노치·홈 막대 크기 (css env(safe-area-inset-*), 화면 픽셀)
  function insets() {
    try {
      const d = document.createElement('div');
      d.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;'
        + 'padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);';
      (document.body || document.documentElement).appendChild(d);
      const cs = getComputedStyle(d);
      const r = { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
      d.remove();
      return r;
    } catch (e) {
      return { top: 0, bottom: 0 };
    }
  }

  function viewSize() {
    const el = document.getElementById('game');
    const w = (el && el.clientWidth) || window.innerWidth || W;
    const h = (el && el.clientHeight) || window.innerHeight || BASE;
    return { w, h };
  }

  function measure() {
    const { w, h } = viewSize();
    const ins = insets();
    const k = W / w; // 화면 픽셀 → 게임 단위 (폭이 꽉 찬다고 보고)
    const it = Math.round(ins.top * k);
    const ib = Math.round(ins.bottom * k);
    let H = Math.round((W * h) / w);
    H = Math.min(H, MAX + it + ib);
    H = Math.max(H, BASE + it + ib);
    H += H % 2;
    const extra = H - it - ib - BASE;
    const top = -(it + Math.floor(extra / 2));
    return { H, TOP: top, BOTTOM: top + H, SAFE_TOP: top + it, SAFE_BOTTOM: top + H - ib, EXTRA: extra, insetTop: it, insetBottom: ib };
  }

  Object.assign(S, measure());

  // 화면(씬)을 만들 때 부른다: 카메라를 올려 기준 화면이 가운데 오게
  S.fit = (scene) => {
    scene.cameras.main.setScroll(0, S.TOP);
    return S;
  };

  // 화면 전체를 덮는 사각형 (창 뒤의 어두운 막 등)
  S.cover = (scene, color, alpha = 1) => scene.add.rectangle(0, S.TOP, W, S.H, color, alpha).setOrigin(0);

  // 게임 좌표 y → 브라우저 화면 위 픽셀 (게임 위에 띄우는 입력 칸 자리)
  S.toPageY = (y, rect) => rect.top + (y - S.TOP) * (rect.width / W);

  // 폰 방향·창 크기가 크게 바뀌면: 로비처럼 안전한 화면일 때만 새 비율로 다시 그린다 (전투 중에는 그대로)
  let timer = null;
  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const m = measure();
      if (Math.abs(m.H - S.H) < 24 && Math.abs(m.TOP - S.TOP) < 24) return;
      if (typeof game === 'undefined' || !game.isBooted) return;
      const active = game.scene.getScenes(true).map((s) => s.scene.key);
      if (active.length !== 1 || active[0] !== 'Title') return;
      if (typeof PWA !== 'undefined' && !PWA.safe()) return;
      Object.assign(S, m);
      game.scale.setGameSize(W, S.H);
      game.scene.getScene('Title').scene.restart({ tab: game.scene.getScene('Title').tab });
    }, 400);
  });

  return S;
})();
