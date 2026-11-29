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
  }

  create() {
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
