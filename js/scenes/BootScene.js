// 그림을 불러오고, 없는 그림은 도형으로 만든 뒤 카드 고르기 화면으로 넘어간다.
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
  }

  create() {
    ART.createFallbacks(this);
    this.scene.start('Draft');
  }
}
