// 시작 화면: 로고, 게임 시작, 사용법, 난이도, (설치할 수 있으면) 홈 화면에 설치.
class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create() {
    const { WIDTH, HEIGHT } = CONFIG;
    fadeInScene(this);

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

    // 나가기 (오른쪽 아래)
    createButton(this, WIDTH - 82, 1205, 132, 66, '나가기', () => this.exitApp(), 0x5a5f8a);
    this.exitUntil = 0;
    this.events.once('shutdown', () => BACKNAV.resume());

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
    HAPTIC.addButton(this, WIDTH - 118, 50); // 진동 켜기/끄기 (안드로이드에서만 보임)
    // 왼쪽 위: 내 이름 (친구 대결용). 누르면 바꾸기
    this.nameText = this.add.text(24, 50, '', {
      fontFamily: CONFIG.FONT, fontSize: '26px', fontStyle: 'bold', color: '#ffffff', stroke: '#1d1f33', strokeThickness: 6,
      backgroundColor: '#1d214099', padding: { x: 12, y: 6 },
    }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });
    const showName = () => this.nameText.setText(PROFILE.name() ? `👤 ${PROFILE.name()} ✎` : '👤 이름 정하기');
    showName();
    this.nameText.on('pointerup', () => PROFILE.ask(this, { title: PROFILE.name() ? '이름 바꾸기' : '이름 정하기', done: showName }));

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

  // 안드로이드 뒤로 가기: 한 번 → 안내, 2초 안에 한 번 더 → 나감 (기록을 다시 쌓지 않았으니 브라우저가 나간다)
  onBack() {
    if (this.backBox && this.backBox.open) { this.backBox.close(); return; }
    quickToast(this, '한 번 더 누르면 종료됩니다', 745); // 게임 시작 버튼 바로 위
    this.time.delayedCall(2000, () => BACKNAV.arm()); // 2초가 지나면 다시 받기
  }

  // 나가기 버튼: 앱 닫기를 시도하고, 안 되면 나가는 방법 안내
  exitApp() {
    BACKNAV.tryClose(() => {
      const sub = BACKNAV.isIOS
        ? '화면 아래에서 위로 밀어\n홈 화면으로 나가세요.'
        : BACKNAV.isAndroid
          ? '뒤로 가기를 한 번 누르거나\n홈 버튼으로 나가세요.'
          : '브라우저 탭이나 창을 닫아 주세요.';
      this.backBox = confirmBox(this, { title: '앱을 직접 닫을 수 없어요', sub, okLabel: '알겠어요', cancelLabel: null, okColor: 0x4c7cf0 });
    });
  }

  startGame() {
    this.scene.stop('HowTo');
    goScene(this, 'Draft');
  }

  startDuel() {
    this.scene.stop('HowTo');
    goScene(this, 'Lobby');
  }
}
