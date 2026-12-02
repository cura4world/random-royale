// 그림을 불러오고, 없는 그림은 도형으로 만든 뒤 시작 화면으로 넘어간다.
// 불러오는 동안: 게임 로고(제목 글꼴·색) + 진행 바 + 짧은 팁 한 줄 (처음 열 때·업데이트 직후 모두 이 화면).
const BOOT_TIPS = [
  '같은 카드 둘이 닿으면 합체해서 더 세져요',
  '가운데 본진 탑을 부수면 바로 이겨요',
  '남은 30초와 연장전은 에너지가 2배로 차요',
  '땅 유닛은 다리로만 강을 건너요',
  '거인은 탑만 노려요. 뒤에 궁수를 붙여 보세요',
  '서리 마법사에게 맞으면 잠깐 느려져요',
  '바위 거북이 쓰러지면 아기 거북 둘이 나와요',
  '카드 탭에서 골드로 카드 레벨을 올릴 수 있어요',
  '친구에게 방 코드를 보내 함께 대결해 보세요',
  '그리폰과 연 궁수는 하늘을 날아요',
];

class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    SCREEN.fit(this);
    const { WIDTH, HEIGHT } = CONFIG;
    const cy = HEIGHT / 2;
    // 배경: 진한 남색 + 가운데 은은한 빛
    this.add.rectangle(0, SCREEN.TOP, WIDTH, SCREEN.H, 0x0b0e1a).setOrigin(0);
    const glow = this.add.graphics();
    for (let i = 8; i >= 1; i--) {
      glow.fillStyle(0x2b3a7a, 0.05 + (8 - i) * 0.02);
      glow.fillCircle(WIDTH / 2, cy - 120, i * 40);
    }
    // 로고 (글꼴을 받으면 주아체로 다시 그림)
    const logo = this.add.text(WIDTH / 2, cy - 140, '랜덤 로얄', {
      fontFamily: CONFIG.FONT, fontSize: '96px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 14,
    }).setOrigin(0.5);
    logo.setShadow(0, 6, '#000000', 0, true, true);
    this.tweens.add({ targets: logo, scale: 1.04, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const sub = this.add.text(WIDTH / 2, cy - 50, '하늘섬 용병 리그', {
      fontFamily: CONFIG.FONT, fontSize: '30px', fontStyle: 'bold', color: '#9fb4ff',
    }).setOrigin(0.5);
    // 진행 바
    const bw = 460;
    const bx = WIDTH / 2 - bw / 2;
    const by = cy + 60;
    const g = this.add.graphics();
    g.fillStyle(0x161a33, 1);
    g.fillRoundedRect(bx - 6, by - 20, bw + 12, 40, 20);
    g.lineStyle(3, 0xffd23f, 0.7);
    g.strokeRoundedRect(bx - 6, by - 20, bw + 12, 40, 20);
    const fill = this.add.graphics();
    const pct = this.add.text(WIDTH / 2, by + 50, '0%', {
      fontFamily: CONFIG.FONT, fontSize: '24px', fontStyle: 'bold', color: '#c9cfe8',
    }).setOrigin(0.5);
    const draw = (v) => {
      fill.clear();
      fill.fillStyle(0xffb020, 1);
      const w = Math.max(28, bw * v);
      fill.fillRoundedRect(bx, by - 14, w, 28, 14);
      fill.fillStyle(0xffffff, 0.25);
      fill.fillRoundedRect(bx + 4, by - 11, w - 8, 8, 4);
      pct.setText(Math.round(v * 100) + '%');
    };
    draw(0);
    this.load.on('progress', draw);
    // 팁 한 줄 (연출용 무작위: 전투 계산과 상관없음)
    const tip = BOOT_TIPS[Math.floor(Math.random() * BOOT_TIPS.length)];
    const tipText = this.add.text(WIDTH / 2, by + 140, '💡 ' + tip, {
      fontFamily: CONFIG.FONT, fontSize: '26px', color: '#ffffff', align: 'center', wordWrap: { width: WIDTH - 120 },
      padding: { x: 8, y: 6 },
    }).setOrigin(0.5);
    this.bootTexts = [logo, sub, pct, tipText];

    ART.preload(this);
    SOUND.preload(this); // 효과음 (배경음은 시작 화면에서 따로 받는다)
    // 게임 글꼴. 굵기를 100~900 으로 알려 줘서 '굵게' 글자도 가짜로 두껍게 만들지 않고 그대로 쓴다
    this.fontReady = Promise.resolve();
    if (window.FontFace && document.fonts) {
      const ff = new FontFace('Jua', 'url(assets/fonts/jua-game.woff2)', { weight: '100 900' });
      document.fonts.add(ff);
      this.fontReady = ff.load().catch(() => {}); // 못 받으면 폰 기본 글꼴로
      // 글꼴이 오면 로딩 화면 글자를 주아체로 다시 그린다
      this.fontReady.then(() => { if (this.sys && this.sys.isActive()) this.bootTexts.forEach((t) => t.active && t.setFontFamily(CONFIG.FONT)); });
    }
  }

  create() {
    SCREEN.fit(this); // 폰 비율만큼 늘어난 화면에서 기준 화면(720x1280)을 가운데로 (js/screen.js)
    // 글꼴을 다 받은 뒤 시작 화면으로 (3초가 넘으면 그냥 시작). 로딩 화면이 너무 번쩍 사라지지 않게 최소 0.5초
    const minShow = new Promise((r) => setTimeout(r, 500));
    Promise.all([Promise.race([this.fontReady, new Promise((r) => setTimeout(r, 3000))]), minShow]).then(() => this.startGame());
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
