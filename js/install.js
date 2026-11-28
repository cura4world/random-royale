// "홈 화면에 설치" 버튼용. 크롬(안드로이드)이 설치할 수 있다고 알려 주는 신호를 미리 받아 둔다.
// 시작 화면(TitleScene)이 이 값을 보고 설치 버튼을 띄운다.
window.RR_INSTALL = {
  prompt: null, // 크롬이 준 설치 신호 (있으면 버튼을 눌러 설치 창을 띄울 수 있음)
  installed: false,
  // 이미 홈 화면 앱으로 실행 중인지 (그러면 설치 안내를 안 보여 준다)
  standalone: window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true,
  isIOS: /iPhone|iPad|iPod/i.test(navigator.userAgent),
  async install() {
    const p = RR_INSTALL.prompt;
    if (!p) return false;
    RR_INSTALL.prompt = null;
    p.prompt();
    const choice = await p.userChoice;
    return choice && choice.outcome === 'accepted';
  },
};

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // 크롬의 작은 안내 띠 대신 게임 안 버튼으로 설치
  RR_INSTALL.prompt = e;
  window.dispatchEvent(new Event('rr-installable'));
});
window.addEventListener('appinstalled', () => {
  RR_INSTALL.prompt = null;
  RR_INSTALL.installed = true;
  window.dispatchEvent(new Event('rr-installable'));
});
