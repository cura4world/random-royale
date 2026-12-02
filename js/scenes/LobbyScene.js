// 친구와 대결: 방 만들기(코드 보여 주기) / 코드로 입장.
// 방 링크(…/?room=코드)로 열면 바로 입장을 시도한다 (BootScene 이 이 화면으로 보낸다).
class LobbyScene extends Phaser.Scene {
  constructor() {
    super('Lobby');
  }

  create(data = {}) {
    SCREEN.fit(this); // 폰 비율만큼 늘어난 화면에서 기준 화면(720x1280)을 가운데로 (js/screen.js)
    const { WIDTH, HEIGHT } = CONFIG;
    fadeInScene(this);
    PWA.check(); // 대결 전에 새 버전이 있는지 한 번 더 (있으면 받아 두었다가 로비로 돌아갈 때 바뀐다)
    // Phaser 는 화면 객체를 다시 쓰므로 지난번 값이 남지 않게 처음으로
    this.done = false;
    this.inputEl = null;
    this.joining = false;
    this.joinBtn = null;
    this.dotsTimer = null;
    this.toastText = null;

    const bg = this.add.image(WIDTH / 2, SCREEN.TOP + SCREEN.H / 2, 'arena_bg');
    bg.setScale(Math.max(WIDTH / bg.width, SCREEN.H / bg.height));
    this.add.rectangle(0, SCREEN.TOP, WIDTH, SCREEN.H, 0x0b0e1a, 0.78).setOrigin(0);

    this.add.text(WIDTH / 2, 120, '친구와 대결', {
      fontFamily: CONFIG.FONT, fontSize: '72px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 12,
    }).setOrigin(0.5);
    const back = this.add.text(40, 120, '‹', {
      fontFamily: CONFIG.FONT, fontSize: '80px', fontStyle: 'bold', color: '#9fb4ff',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    back.on('pointerup', () => this.leave());

    SOUND.ensureMusic(this);
    SOUND.music(this, 'music_menu');
    SOUND.addMuteButton(this, WIDTH - 46, 120);

    this.panel = this.add.container(0, 0);
    this.events.once('shutdown', () => this.removeInput());

    const begin = () => (data.join ? this.showJoin(data.join, true) : this.showMenu());
    // 처음 친구 대결을 누르면 이름을 한 번 묻는다 (시작 화면에서 바꿀 수 있음)
    if (!PROFILE.name()) {
      PROFILE.ask(this, {
        title: '이름을 정해 주세요',
        sub: '친구 대결 때 친구에게 보이는 이름이에요.\n나중에 시작 화면에서 바꿀 수 있어요.',
        cancel: true,
        done: begin,
        onCancel: () => this.leave(),
      });
    } else begin();
  }

  clear() {
    this.panel.removeAll(true);
    this.removeInput();
    if (this.dotsTimer) { this.dotsTimer.remove(); this.dotsTimer = null; }
  }

  text(y, str, size = 28, color = '#c9cfe8', bold = false) {
    const t = this.add.text(CONFIG.WIDTH / 2, y, str, {
      fontFamily: CONFIG.FONT, fontSize: size + 'px', color, align: 'center', fontStyle: bold ? 'bold' : 'normal',
      wordWrap: { width: CONFIG.WIDTH - 100 }, lineSpacing: 8,
    }).setOrigin(0.5);
    this.panel.add(t);
    return t;
  }

  button(y, w, h, label, fn, color) {
    const b = createButton(this, CONFIG.WIDTH / 2, y, w, h, label, fn, color);
    this.panel.add(b);
    return b;
  }

  // "…" 가 움직이는 안내 글
  waiting(t, msg) {
    let n = 0;
    t.setText(msg);
    if (this.dotsTimer) this.dotsTimer.remove();
    this.dotsTimer = this.time.addEvent({ delay: 450, loop: true, callback: () => { n = (n + 1) % 4; t.setText(msg + '.'.repeat(n)); } });
  }

  stopWaiting(t, msg, color) {
    if (this.dotsTimer) { this.dotsTimer.remove(); this.dotsTimer = null; }
    t.setText(msg);
    if (color) t.setColor(color);
  }

  // ---------------- 처음: 고르기 ----------------
  showMenu() {
    this.clear();
    const me = this.text(215, `내 이름: ${PROFILE.name()}  ✎`, 28, '#ffd23f', true);
    me.setInteractive({ useHandCursor: true });
    me.on('pointerup', () => PROFILE.ask(this, { title: '이름 바꾸기', done: () => this.showMenu() }));
    this.text(330, '한 명이 방을 만들고,\n다른 한 명이 코드를 넣으면 연결돼요.\n같은 와이파이가 아니어도 돼요.', 30, '#e8ebff');
    this.button(540, 460, 116, '방 만들기', () => this.showHost());
    this.button(690, 460, 104, '코드로 입장', () => this.showJoin(), 0x4c7cf0);
    // 최근에 대결한 친구 전적
    const recent = PROFILE.recent(3);
    if (recent.length) {
      this.text(820, '최근 친구 전적', 24, '#c9cfe8', true);
      recent.forEach((r, i) => this.text(865 + i * 40, `${r.name}   ${r.w}승 ${r.l}패${r.d ? ` ${r.d}무` : ''}`, 26, '#e8ebff'));
      this.text(1010, '두 사람 모두 인터넷이 연결되어 있어야 해요.', 22, '#8a93b8');
    } else {
      this.text(860, '두 사람 모두 인터넷이 연결되어 있어야 해요.\n대결 중에는 화면이 꺼지지 않아요.', 24, '#8a93b8');
    }
  }

  // ---------------- 방 만들기 ----------------
  async showHost() {
    this.clear();
    const status = this.text(330, '', 30, '#ffd23f', true);
    this.waiting(status, '방을 만드는 중');
    let code;
    try {
      code = await NET.host();
    } catch (e) {
      if (!this.sys.isActive()) return;
      this.stopWaiting(status, LobbyScene.errorText(e), '#ff9b9b');
      this.button(560, 360, 96, '다시 해 보기', () => this.showHost());
      this.button(680, 300, 80, '돌아가기', () => { NET.close(); this.showMenu(); }, 0x5a5f8a);
      return;
    }
    if (!this.sys.isActive()) return;
    this.clear();
    this.text(250, '방 코드', 30, '#c9cfe8', true);
    const g = this.add.graphics();
    g.fillStyle(0x0f1328, 1);
    g.fillRoundedRect(CONFIG.WIDTH / 2 - 250, 290, 500, 140, 24);
    g.lineStyle(5, 0xffd23f, 1);
    g.strokeRoundedRect(CONFIG.WIDTH / 2 - 250, 290, 500, 140, 24);
    this.panel.add(g);
    this.text(360, code.split('').join(' '), 88, '#ffd23f', true);
    this.text(475, '친구에게 이 코드를 알려 주세요', 28, '#e8ebff');
    this.button(590, 440, 100, '링크 보내기', () => this.share(), 0x9b59d0);
    this.button(705, 300, 80, '코드 복사', () => this.copy(code, '코드를 복사했어요'), 0x4c7cf0);
    const st = this.text(830, '', 30, '#7ee08a', true);
    this.waiting(st, '친구를 기다리는 중');
    this.text(900, '링크를 보내려고 카톡에 다녀와도 방은 그대로예요', 22, '#8a93b8');
    this.button(1010, 260, 76, '취소', () => { NET.close(); this.showMenu(); }, 0x5a5f8a);
    NET.onStatus(this, (s) => {
      if (s === 'ok') this.connected(st);
      else if (s === 'version') this.stopWaiting(st, '친구 게임 버전이 달라요. 앱을 닫았다 다시 열면 업데이트돼요.', '#ff9b9b');
    });
  }

  async share() {
    const url = NET.roomLink();
    const text = `랜덤 로얄 친구 대결! 방 코드 ${NET.code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: '랜덤 로얄', text, url });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return; // 보내기 창을 닫음
      }
    }
    this.copy(text + '\n' + url, '링크를 복사했어요. 카톡에 붙여 넣으세요');
  }

  copy(str, msg) {
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.style.cssText = 'position:fixed;left:-1000px;top:0;';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) { /* 복사 못 함 */ }
      ta.remove();
      this.toast(msg);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(str).then(() => this.toast(msg), fallback);
    else fallback();
  }

  toast(msg) {
    if (this.toastText) this.toastText.destroy();
    const t = this.add.text(CONFIG.WIDTH / 2, 1180, msg, {
      fontFamily: CONFIG.FONT, fontSize: '26px', fontStyle: 'bold', color: '#ffffff', backgroundColor: '#2d3a7a',
      padding: { x: 18, y: 10 },
    }).setOrigin(0.5).setDepth(10);
    this.toastText = t;
    this.tweens.add({ targets: t, alpha: 0, delay: 1600, duration: 400, onComplete: () => t.destroy() });
  }

  // ---------------- 코드로 입장 ----------------
  showJoin(prefill = '', auto = false) {
    this.clear();
    this.text(280, '친구에게 받은 코드 5글자', 32, '#e8ebff', true);
    this.makeInput(prefill, 400);
    this.joinBtn = this.button(560, 360, 104, '입장', () => this.tryJoin(this.inputEl ? this.inputEl.value : prefill));
    this.joinStatus = this.text(680, '', 28, '#ffd23f', true);
    this.button(800, 300, 80, '돌아가기', () => { NET.close(); this.showMenu(); }, 0x5a5f8a);
    if (auto && prefill) this.tryJoin(prefill);
  }

  async tryJoin(raw) {
    if (this.joining) return;
    const code = NET.cleanCode(raw);
    if (code.length !== NET.CODE_LEN) {
      this.joinStatus.setColor('#ff9b9b').setText(`코드 ${NET.CODE_LEN}글자를 넣어 주세요`);
      return;
    }
    if (this.inputEl) { this.inputEl.value = code; this.inputEl.blur(); }
    this.joining = true;
    this.joinBtn.setEnabled(false);
    this.joinStatus.setColor('#ffd23f');
    this.waiting(this.joinStatus, '연결하는 중');
    try {
      await NET.join(code, () => this.waiting(this.joinStatus, '중계 서버로 연결하는 중'));
      if (!this.sys.isActive()) return;
      this.connected(this.joinStatus);
    } catch (e) {
      NET.close(true);
      if (!this.sys.isActive()) return;
      this.joining = false;
      this.joinBtn.setEnabled(true);
      this.stopWaiting(this.joinStatus, LobbyScene.errorText(e), '#ff9b9b');
    }
  }

  // 코드 입력 칸 (폰 글자판을 쓰려고 진짜 HTML 입력 칸을 게임 화면 위에 띄운다)
  makeInput(value, y) {
    const el = document.createElement('input');
    el.type = 'text';
    el.maxLength = NET.CODE_LEN;
    el.autocomplete = 'off';
    el.setAttribute('autocapitalize', 'characters');
    el.setAttribute('autocorrect', 'off');
    el.spellcheck = false;
    el.placeholder = '코드';
    el.value = NET.cleanCode(value);
    el.className = 'rr-code-input';
    el.addEventListener('input', () => {
      const v = NET.cleanCode(el.value);
      if (v !== el.value) el.value = v;
    });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.tryJoin(el.value); });
    document.body.appendChild(el);
    this.inputEl = el;
    this.inputY = y;
    this.placeInput = () => {
      if (!this.inputEl) return;
      const r = this.game.canvas.getBoundingClientRect();
      const s = r.width / CONFIG.WIDTH;
      Object.assign(el.style, {
        left: r.left + (CONFIG.WIDTH / 2 - 230) * s + 'px',
        top: SCREEN.toPageY(y - 60, r) + 'px',
        width: 460 * s + 'px',
        height: 120 * s + 'px',
        fontSize: Math.max(16, 64 * s) + 'px',
        borderRadius: 20 * s + 'px',
      });
    };
    this.placeInput();
    this.scale.on('resize', this.placeInput);
    window.addEventListener('resize', this.placeInput);
  }

  removeInput() {
    if (!this.inputEl) return;
    this.scale.off('resize', this.placeInput);
    window.removeEventListener('resize', this.placeInput);
    this.inputEl.remove();
    this.inputEl = null;
  }

  connected(statusText) {
    if (this.done) return;
    this.done = true;
    KEEPAWAKE.on();
    this.removeInput();
    this.stopWaiting(statusText, `연결됐어요! 상대: ${DUEL.oppLabel()}\n전적 ${PROFILE.recordText(NET.oppId)}`, '#7ee08a');
    SOUND.play(this, 'deck_reveal');
    this.time.delayedCall(700, () => goScene(this, 'DuelDraft'));
  }

  onBack() {
    this.leave();
  }

  leave() {
    NET.close();
    KEEPAWAKE.off();
    goScene(this, 'Title');
  }

  static errorText(e) {
    const type = (e && (e.type || e.message)) || '';
    return {
      'peer-unavailable': '그 코드의 방이 없어요.\n코드를 다시 확인해 주세요.',
      timeout: '연결이 안 돼요.\n두 폰 모두 인터넷을 확인하고 다시 해 주세요.',
      version: '친구와 게임 버전이 달라요.\n둘 다 앱을 닫았다 다시 열면 업데이트돼요.',
      full: '이미 다른 친구가 들어간 방이에요.',
      lib: '연결 도구를 받지 못했어요.\n인터넷을 확인해 주세요.',
      network: '연결 서버에 닿지 않아요.\n잠시 뒤 다시 해 주세요.',
      'server-error': '연결 서버에 닿지 않아요.\n잠시 뒤 다시 해 주세요.',
      'socket-error': '연결 서버에 닿지 않아요.\n잠시 뒤 다시 해 주세요.',
      'socket-closed': '연결 서버에 닿지 않아요.\n잠시 뒤 다시 해 주세요.',
      'browser-incompatible': '이 브라우저는 친구 대결을 할 수 없어요.\n크롬이나 Safari로 열어 주세요.',
      webrtc: '연결이 안 돼요.\n와이파이를 바꾸거나 잠시 뒤 다시 해 주세요.',
    }[type] || `연결이 안 돼요 (${type || '알 수 없음'})`;
  }
}
