// 시작 화면: 로고, 게임 시작, 사용법, 난이도, (설치할 수 있으면) 홈 화면에 설치.
class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create() {
    const { WIDTH, HEIGHT } = CONFIG;

    // 배경: 경기장 그림을 화면 높이에 맞춰 깔고 어둡게
    const bg = this.add.image(WIDTH / 2, HEIGHT / 2, 'arena_bg');
    const s = Math.max(WIDTH / bg.width, HEIGHT / bg.height);
    bg.setScale(s);
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x0b0e1a, 0.55).setOrigin(0);
    const shade = this.add.graphics();
    shade.fillGradientStyle(0x0b0e1a, 0x0b0e1a, 0x0b0e1a, 0x0b0e1a, 0, 0, 0.9, 0.9);
    shade.fillRect(0, HEIGHT * 0.55, WIDTH, HEIGHT * 0.45);

    // 로고
    const logo = this.add.text(WIDTH / 2, 190, '랜덤 로얄', {
      fontFamily: CONFIG.FONT, fontSize: '120px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 16,
    }).setOrigin(0.5);
    logo.setShadow(0, 8, '#000000', 0, true, true);
    this.tweens.add({ targets: logo, scale: 1.04, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const rib = this.add.graphics();
    rib.fillStyle(0x3b82f6, 1);
    rib.fillRoundedRect(WIDTH / 2 - 190, 270, 380, 54, 27);
    rib.lineStyle(4, 0x1d1f33, 1);
    rib.strokeRoundedRect(WIDTH / 2 - 190, 270, 380, 54, 27);
    this.add.text(WIDTH / 2, 297, '하늘섬 용병 리그', {
      fontFamily: CONFIG.FONT, fontSize: '32px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 5,
    }).setOrigin(0.5);

    // 용병들 (거인, 궁수 뒤 / 검사 앞)
    const hero = (key, x, y, w, delay) => {
      const img = this.add.image(x, y, UNITS[key].art).setOrigin(0.5, 1);
      img.setScale(w / img.width);
      this.tweens.add({ targets: img, y: y - 10, duration: 1100, delay, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      return img;
    };
    const glow = this.add.graphics();
    glow.fillStyle(0xffd23f, 0.18);
    glow.fillEllipse(WIDTH / 2, 700, 560, 90);
    hero('giant', 175, 690, 230, 200);
    hero('archer', 555, 690, 190, 400);
    hero('swordsman', WIDTH / 2, 720, 260, 0);

    // 버튼
    createButton(this, WIDTH / 2, 830, 460, 116, '게임 시작', () => this.startGame());
    createButton(this, WIDTH / 2 - 115, 965, 270, 84, '친구와 대결', () => this.startDuel(), 0xe8773a);
    createButton(this, WIDTH / 2 + 150, 965, 180, 84, '사용법', () => this.openHowTo(), 0x4c7cf0);

    // 난이도 (config.js 의 LEVELS 에 있는 만큼 버튼이 생긴다)
    this.add.text(WIDTH / 2, 1050, '컴퓨터 난이도', {
      fontFamily: CONFIG.FONT, fontSize: '24px', color: '#c9cfe8',
    }).setOrigin(0.5);
    const levels = Object.keys(CONFIG.AI.LEVELS);
    const bw = Math.min(200, 440 / levels.length);
    this.levelBtns = levels.map((k, i) => {
      const x = WIDTH / 2 + (i - (levels.length - 1) / 2) * (bw + 12);
      const b = createButton(this, x, 1105, bw, 70, CONFIG.AI.LEVELS[k].label, () => this.setLevel(k), 0x3a4170);
      b.key = k;
      return b;
    });
    this.refreshLevel();

    // 설치 안내
    this.installArea = this.add.container(WIDTH / 2, 1205);
    this.refreshInstall();
    this.onInstallable = () => this.refreshInstall();
    window.addEventListener('rr-installable', this.onInstallable);
    this.events.once('shutdown', () => window.removeEventListener('rr-installable', this.onInstallable));

    // 소리: 배경음(없으면 받기)과 오른쪽 위 켜기/끄기 버튼
    SOUND.ensureMusic(this);
    SOUND.music(this, 'music_menu');
    SOUND.addMuteButton(this, WIDTH - 50, 50);

    // 처음 한 번은 사용법을 자동으로 보여 준다
    if (!SETTINGS.get('seenHowTo', false) && !CONFIG.DEBUG) this.time.delayedCall(500, () => this.openHowTo());
  }

  setLevel(k) {
    SETTINGS.set('difficulty', k);
    this.refreshLevel();
  }

  refreshLevel() {
    const cur = SETTINGS.level();
    // 고른 난이도는 초록, 나머지는 어둡게
    this.levelBtns.forEach((b) => {
      const on = b.key === cur;
      b.setColor(on ? 0x2fbf71 : 0x3a4170);
      b.label.setColor(on ? '#ffffff' : '#9aa3cc');
    });
  }

  refreshInstall() {
    const area = this.installArea;
    area.removeAll(true);
    const I = window.RR_INSTALL;
    if (!I || I.standalone || I.installed) return; // 이미 앱으로 설치·실행 중
    if (I.prompt) {
      const btn = createButton(this, 0, 0, 380, 78, '홈 화면에 설치', async () => {
        await I.install();
        this.refreshInstall();
      }, 0x9b59d0);
      area.add(btn);
    } else if (I.isIOS) {
      area.add(this.add.text(0, 0, 'Safari 공유 버튼 → "홈 화면에 추가"로 앱처럼 설치할 수 있어요', {
        fontFamily: CONFIG.FONT, fontSize: '21px', color: '#c9cfe8', align: 'center', wordWrap: { width: 640 },
      }).setOrigin(0.5));
    }
  }

  openHowTo() {
    if (this.scene.isActive('HowTo')) return;
    this.scene.launch('HowTo');
  }

  startGame() {
    this.scene.stop('HowTo');
    this.scene.start('Draft');
  }

  startDuel() {
    this.scene.stop('HowTo');
    this.scene.start('Lobby');
  }
}
