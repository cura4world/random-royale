// 내 이름(닉네임)과 친구별 전적. 모두 이 폰에만 저장된다 (SETTINGS → localStorage).
//   PROFILE.name() / setName()      내 이름 (최대 8글자)
//   PROFILE.id()                    이 폰의 고유 번호 (친구 폰이 전적을 나눠 적을 때 씀, 처음 한 번 무작위로 만듦)
//   PROFILE.addResult(친구번호, 이름, 'win'|'lose'|'draw')
//   PROFILE.recordText(친구번호)    "3승 2패 1무" / "첫 대결"
//   PROFILE.ask(scene, {...})       이름 묻는 창
//   PROFILE.josa('아들', '이', '가') → '아들이' (받침에 맞는 조사)
const PROFILE = (() => {
  const MAX = 8;

  function clean(s) {
    return String(s || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX);
  }

  function name() { return clean(SETTINGS.get('nickname', '')); }
  function setName(n) { SETTINGS.set('nickname', clean(n)); }

  function id() {
    let v = SETTINGS.get('playerId', '');
    if (!v) {
      const buf = new Uint32Array(2);
      crypto.getRandomValues(buf);
      v = buf[0].toString(36) + buf[1].toString(36);
      SETTINGS.set('playerId', v);
    }
    return v;
  }

  function records() { return SETTINGS.get('records', {}) || {}; }

  function addResult(oppId, oppName, result) {
    if (!oppId || !['win', 'lose', 'draw'].includes(result)) return null;
    const all = records();
    const r = all[oppId] || { name: '', w: 0, l: 0, d: 0 };
    r.name = clean(oppName) || r.name || '친구';
    r[{ win: 'w', lose: 'l', draw: 'd' }[result]] += 1;
    r.t = Date.now();
    all[oppId] = r;
    SETTINGS.set('records', all);
    return r;
  }

  function recordText(oppId) {
    const r = records()[oppId];
    if (!r || !(r.w + r.l + r.d)) return '첫 대결';
    return `${r.w}승 ${r.l}패` + (r.d ? ` ${r.d}무` : '');
  }

  // 최근에 대결한 친구들 (시작 화면·친구와 대결 화면에 보여 줌)
  function recent(n = 3) {
    return Object.entries(records()).map(([k, r]) => ({ id: k, ...r })).sort((a, b) => (b.t || 0) - (a.t || 0)).slice(0, n);
  }

  // 받침이 있으면 withB, 없으면 noB. 한글로 끝나지 않으면 '이(가)' 처럼 둘 다
  function josa(word, withB, noB) {
    const w = String(word);
    const c = w.charCodeAt(w.length - 1);
    if (c >= 0xac00 && c <= 0xd7a3) return w + ((c - 0xac00) % 28 ? withB : noB);
    return `${w}${withB}(${noB})`;
  }

  // 이름 묻는 창. done(이름) 은 확인을 누르면, onCancel 은 취소를 누르면 (cancel 이 있을 때만 취소 버튼)
  function ask(scene, { title = '내 이름', sub = '친구 대결 때 친구에게 보이는 이름이에요', cancel = true, done, onCancel } = {}) {
    const { WIDTH, HEIGHT } = CONFIG;
    const depth = 6000;
    const y = HEIGHT / 2 - 20;
    const c = scene.add.container(0, 0).setDepth(depth);
    const dim = scene.add.rectangle(0, SCREEN.TOP, WIDTH, SCREEN.H, 0x0b0e1a, 0.78).setOrigin(0).setInteractive();
    const g = scene.add.graphics();
    g.fillStyle(0x1d2140, 1);
    g.fillRoundedRect(60, y - 230, WIDTH - 120, 430, 30);
    g.lineStyle(5, 0xffd23f, 1);
    g.strokeRoundedRect(60, y - 230, WIDTH - 120, 430, 30);
    const t1 = scene.add.text(WIDTH / 2, y - 175, title, {
      fontFamily: CONFIG.FONT, fontSize: '44px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1d1f33', strokeThickness: 8,
    }).setOrigin(0.5);
    const t2 = scene.add.text(WIDTH / 2, y - 115, sub, {
      fontFamily: CONFIG.FONT, fontSize: '24px', color: '#c9cfe8', align: 'center', wordWrap: { width: WIDTH - 180 },
    }).setOrigin(0.5);
    const hint = scene.add.text(WIDTH / 2, y + 62, `${MAX}글자까지`, {
      fontFamily: CONFIG.FONT, fontSize: '22px', color: '#8a93b8',
    }).setOrigin(0.5);
    c.add([dim, g, t1, t2, hint]);

    // 폰 글자판을 쓰려고 진짜 HTML 입력 칸을 게임 화면 위에 띄운다
    const el = document.createElement('input');
    el.type = 'text';
    el.maxLength = MAX;
    el.autocomplete = 'off';
    el.spellcheck = false;
    el.placeholder = '예: 아들';
    el.setAttribute('enterkeyhint', 'done');
    el.value = name();
    el.className = 'rr-code-input rr-name-input';
    document.body.appendChild(el);
    const place = () => {
      const r = scene.game.canvas.getBoundingClientRect();
      const s = r.width / WIDTH;
      Object.assign(el.style, {
        left: r.left + (WIDTH / 2 - 230) * s + 'px',
        top: SCREEN.toPageY(y - 55, r) + 'px',
        width: 460 * s + 'px',
        height: 96 * s + 'px',
        fontSize: Math.max(16, 46 * s) + 'px',
        borderRadius: 18 * s + 'px',
      });
    };
    place();
    scene.scale.on('resize', place);
    window.addEventListener('resize', place);

    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      scene.scale.off('resize', place);
      window.removeEventListener('resize', place);
      el.remove();
      c.destroy();
    };
    scene.events.once('shutdown', close);

    const ok = () => {
      const v = clean(el.value);
      if (!v) {
        hint.setText('이름을 넣어 주세요').setColor('#ff9b9b');
        el.focus();
        return;
      }
      setName(v);
      close();
      if (done) done(v);
    };
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
    const okBtn = createButton(scene, cancel ? WIDTH / 2 + 110 : WIDTH / 2, y + 130, cancel ? 200 : 300, 86, '확인', ok);
    okBtn.setDepth(depth + 1);
    c.add(okBtn);
    if (cancel) {
      const no = createButton(scene, WIDTH / 2 - 110, y + 130, 200, 86, '취소', () => { close(); if (onCancel) onCancel(); }, 0x5a5f8a);
      c.add(no);
    }
    return { close };
  }

  return { name, setName, id, addResult, recordText, recent, josa, ask, MAX };
})();
