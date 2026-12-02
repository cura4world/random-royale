// 그림을 불러오고, 없는 그림은 도형으로 만든 뒤 시작 화면으로 넘어간다.
class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    const { WIDTH, HEIGHT } = CONFIG;
    this.add.text(WIDTH / 2, HEIGHT / 2, '불러오는 중...', {
      fontFamily: CONFIG.FONT, fontSize: '36px', color: '#ffffff',
    }).setOrigin(0.5);
    ART.preload(this);
    SOUND.preload(this); // 효과음 (배경음은 시작 화면에서 따로 받는다)
    // 게임 글꼴. 굵기를 100~900 으로 알려 줘서 '굵게' 글자도 가짜로 두껍게 만들지 않고 그대로 쓴다
    this.fontReady = Promise.resolve();
    if (window.FontFace && document.fonts) {
      const ff = new FontFace('Jua', 'url(assets/fonts/jua-game.woff2)', { weight: '100 900' });
      document.fonts.add(ff);
      this.fontReady = ff.load().catch(() => {}); // 못 받으면 폰 기본 글꼴로
    }
  }

  create() {
    SCREEN.fit(this); // 폰 비율만큼 늘어난 화면에서 기준 화면(720x1280)을 가운데로 (js/screen.js)
    // 글꼴을 다 받은 뒤 시작 화면으로 (3초가 넘으면 그냥 시작)
    Promise.race([this.fontReady, new Promise((r) => setTimeout(r, 3000))]).then(() => this.startGame());
  }

  startGame() {
    ART.createFallbacks(this);
    SOUND.applyMute(this.game); // 지난번에 소리를 껐으면 꺼진 채로
    SOUND.installResume(this.game);
    // 방 링크(…/?room=코드)로 열었으면 바로 친구 대결 입장. 주소에서 코드는 지운다 (새로고침해도 다시 들어가지 않게)
    const params = new URLSearchParams(location.search);
    const room = params.get('room');
    if (room) {
      params.delete('room');
      const q = params.toString();
      history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
      this.scene.start('Lobby', { join: room });
      return;
    }
    this.scene.start('Title');
  }
}
