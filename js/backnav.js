// 안드로이드 뒤로 가기 버튼(과 브라우저 뒤로 가기) 처리, 그리고 시작 화면 "나가기".
//
// 웹 게임은 뒤로 가기를 직접 받을 수 없어서, 처음 화면을 터치할 때 방문 기록을 하나 더 쌓아 둔다.
// 뒤로 가기를 누르면 그 기록이 빠지면서 'popstate' 가 오고, 그때 지금 화면의 onBack() 을 부른다.
//   시작 화면        "한 번 더 누르면 종료됩니다" → 2초 안에 또 누르면 (쌓아 둔 기록이 없으니) 진짜로 나간다
//   카드 고르기·전투  "정말 나갈까요?" (친구 대결이면 상대 폰에 "○○이 나갔어요")
//   그 밖의 화면      한 단계 뒤로 (처음 화면 등)
// 크롬은 사람이 터치하지 않은 채 쌓은 기록은 건너뛸 수 있어서, 기록은 터치할 때 쌓는다.
const BACKNAV = (() => {
  let armed = false;      // 기록을 하나 쌓아 둔 상태 (뒤로 가기를 한 번 받을 수 있음)
  let ignoreNext = false; // 우리가 일부러 기록을 뺀 것 (나가기 버튼)
  let off = false;        // 나가는 중: 다시 쌓지 않음

  function arm() {
    if (armed || off) return;
    try {
      history.pushState({ rr: 'back' }, '');
      armed = true;
    } catch (e) { /* 기록을 못 쌓는 환경 */ }
  }

  document.addEventListener('pointerdown', arm, true);

  window.addEventListener('popstate', () => {
    if (ignoreNext) { ignoreNext = false; armed = false; return; }
    if (!armed) return;
    armed = false;
    handle();
  });

  // 지금 맨 위에 보이는 화면부터 onBack 이 있는 화면을 찾아 맡긴다
  function handle() {
    if (typeof game === 'undefined') return;
    const scenes = game.scene.getScenes(true).slice().reverse();
    for (const s of scenes) {
      if (typeof s.onBack === 'function') {
        s.onBack();
        return;
      }
    }
  }

  // 다음 뒤로 가기는 막지 않고 그대로 나가게 (쌓아 둔 기록을 뺀다)
  function release() {
    off = true;
    if (armed) {
      ignoreNext = true;
      history.back();
    }
  }

  // 나가기를 그만두면 다시 받을 수 있게
  function resume() {
    off = false;
  }

  // 시작 화면 "나가기": 앱(창) 닫기를 시도한다. 설치한 앱을 홈 화면에서 막 열었으면 대개 닫힌다.
  // 안 닫히면 false → 안내를 띄우고, 다음 뒤로 가기에 바로 나가지도록 기록을 뺀다.
  function tryClose(onFail) {
    try { window.close(); } catch (e) { /* 막힘 */ }
    setTimeout(() => {
      if (document.hidden) return; // 닫혔거나 다른 앱으로 넘어감
      release();
      onFail();
    }, 350);
  }

  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(navigator.userAgent);

  return { arm, release, resume, tryClose, isIOS, isAndroid, get armed() { return armed; } };
})();
