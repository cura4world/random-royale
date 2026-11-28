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
    this.scene.start('Title');
  }
}
