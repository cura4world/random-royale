// 서비스 워커(sw.js) 등록과 자동 업데이트.
//
//   앱을 열 때 · 앱으로 돌아올 때(30초에 한 번까지) · 친구 대결 방에 들어갈 때 새 버전이 있는지 본다.
//   새 버전이 있으면 뒤에서 게임 파일을 받고("새 버전 받는 중…"), 다 받으면
//   안전한 화면(처음 불러오는 중, 로비에 아무 창도 안 열림)에서만 "업데이트 중…"을 잠깐 띄우고 새로 불러온다.
//   카드 고르기·전투·결과·친구 대결 방에서는 절대 새로 불러오지 않는다 (로비로 돌아오면 그때 바꾼다).
//
// 주소 뒤에 붙이는 시험용 표시:
//   ?debug=1     자동 대전 도구·테스트 도우미: 서비스 워커를 쓰지 않는다 (&sw=1 을 더하면 씀)
//   ?nosw        서비스 워커를 쓰지 않는다
//   ?reset-sw    저장된 게임 파일과 서비스 워커를 지우고 새로 시작 (고장 났을 때 비상구)
const PWA = (() => {
  const q = new URLSearchParams(location.search);
  const secure = location.protocol === 'https:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const supported = 'serviceWorker' in navigator && secure;
  const enabled = supported && !q.has('nosw') && !q.has('reset-sw') && (!q.has('debug') || q.has('sw'));

  let reg = null;
  let waiting = null;      // 다 받아서 바꿀 차례를 기다리는 새 서비스 워커
  let state = 'idle';      // idle | downloading | ready | applying
  let reloading = false;
  let lastCheck = 0;
  let version = null;
  let lastError = null;   // 등록 실패 이유 (점검용)
  let startedAt = null;
  const history_ = [];   // 처음 설치 단계 (점검용)
  const hadController = supported && !!navigator.serviceWorker.controller; // 처음 설치면 false
  const listeners = [];

  function setState(s) {
    state = s;
    banner(s === 'downloading' ? '새 버전 받는 중…' : null);
    listeners.forEach((f) => { try { f(s); } catch (e) { /* 무시 */ } });
  }

  // ---- 비상구: 저장된 것 모두 지우고 새로 ----
  if (supported && q.has('reset-sw')) {
    (async () => {
      try {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k.startsWith('rr-')).map((k) => caches.delete(k)));
      } catch (e) { /* 그래도 새로 연다 */ }
      q.delete('reset-sw');
      const qs = q.toString();
      location.replace(location.pathname + (qs ? '?' + qs : ''));
    })();
  }

  // ---- 지금 새로 불러와도 되는 화면인가 ----
  function safe() {
    if (typeof game === 'undefined' || !game.scene || !game.isBooted) return true; // 아직 게임이 안 떴다
    const active = game.scene.getScenes(true).map((s) => s.scene.key);
    if (!active.every((k) => k === 'Boot' || k === 'Title')) return false; // 카드 고르기·전투·결과·친구 대결·사용법
    if (active.includes('Title')) {
      const t = game.scene.getScene('Title');
      if (t._leaving) return false;
      if ((t.popups || []).some((b) => b.open)) return false; // 설정·상자·새 카드 같은 창이 열려 있음
      if (t.backBox && t.backBox.open) return false;
    }
    if (document.querySelector('#inapp-guide, #rr-guide, .rr-code-input')) return false;
    return true;
  }

  function apply() {
    if (!waiting || state === 'applying' || !safe()) return;
    setState('applying');
    cover('업데이트 중…');
    try { waiting.postMessage({ type: 'SKIP_WAITING' }); } catch (e) { /* 아래 시간 넘김으로 */ }
    // 새 서비스 워커가 맡으면 controllerchange → 새로 불러오기. 4초 안에 안 되면 그냥 새로 불러온다.
    setTimeout(reload, 4000);
  }

  function reload() {
    if (reloading) return;
    reloading = true;
    location.reload();
  }

  function ready(w) {
    waiting = w;
    setState('ready');
    apply();
  }

  function watch(r) {
    if (r.waiting && navigator.serviceWorker.controller) ready(r.waiting);
    r.addEventListener('updatefound', () => {
      const w = r.installing;
      history_.push('found');
      if (!w || !navigator.serviceWorker.controller) return; // 처음 설치: 바꿀 옛 버전이 없다
      setState('downloading');
      w.addEventListener('statechange', () => {
        if (w.state === 'installed') ready(w);
        else if (w.state === 'redundant' && state === 'downloading') setState('idle'); // 받다가 실패: 옛 버전 그대로, 다음에 다시
      });
    });
  }

  async function check(force) {
    if (!reg || state === 'applying') return;
    const now = Date.now();
    if (!force && now - lastCheck < 30000) return;
    lastCheck = now;
    try { await reg.update(); } catch (e) { /* 인터넷이 없으면 다음에 */ }
  }

  async function start() {
    startedAt = Date.now();
    try {
      reg = await navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' });
      const first = reg.installing;
      if (first) { history_.push('installing'); first.addEventListener('statechange', () => history_.push(first.state)); }
      watch(reg);
      // 이미 설치돼 있던 서비스 워커면 register 는 새 버전을 보지 않는다 → 열 때마다 직접 확인
      if (hadController) check(true);
      else lastCheck = Date.now(); // 처음 설치: 방금 받은 것이 최신
    } catch (e) {
      lastError = (e && e.message) || String(e);
      console.warn('[pwa] 서비스 워커 등록 실패', lastError);
    }
  }

  if (enabled) {
    navigator.serviceWorker.addEventListener('message', (e) => {
      const d = e.data || {};
      if (d.type === 'INSTALL_FAILED') { lastError = 'install ' + d.version + ': ' + d.error; console.warn('[pwa] 새 버전 받기 실패 (옛 버전 그대로, 다음에 다시)', lastError); }
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController || state === 'applying') reload(); // 처음 설치 때(옛 버전 없음)는 새로 불러오지 않는다
    });
    // 게임 파일을 먼저 받게 페이지를 다 불러온 뒤 등록한다. 'load' 가 늦어지는 경우(소리·영상 받는 중 등)에도 4초 뒤엔 등록.
    let started = false;
    const go = () => { if (!started) { started = true; start(); } };
    if (document.readyState === 'complete') go();
    else { window.addEventListener('load', go); setTimeout(go, 4000); }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(false); });
    setInterval(() => { if (state === 'ready') apply(); }, 1000);  // 기다리는 새 버전: 안전한 화면이 되면 바꾼다
    setInterval(() => check(true), 30 * 60 * 1000);                 // 오래 켜 둔 경우
  }

  // 지금 쓰고 있는 버전 (sw.js 에게 묻는다). 서비스 워커가 없으면 null
  async function getVersion() {
    if (version) return version;
    const c = supported && navigator.serviceWorker.controller;
    if (!c) return null;
    version = await new Promise((res) => {
      const ch = new MessageChannel();
      const t = setTimeout(() => res(null), 1500);
      ch.port1.onmessage = (e) => { clearTimeout(t); res(e.data && e.data.version); };
      c.postMessage({ type: 'VERSION' }, [ch.port2]);
    });
    return version;
  }

  // ---- 화면에 띄우는 것 (게임 위 HTML) ----
  function banner(text) {
    let el = document.getElementById('rr-update-banner');
    if (!text) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement('div');
      el.id = 'rr-update-banner';
      (document.body || document.documentElement).appendChild(el);
    }
    el.textContent = text;
  }
  function cover(text) {
    banner(null);
    const el = document.createElement('div');
    el.id = 'rr-update-cover';
    el.innerHTML = '<div class="spin"></div><div class="t"></div>';
    el.querySelector('.t').textContent = text;
    (document.body || document.documentElement).appendChild(el);
  }

  return {
    get enabled() { return enabled; },
    get state() { return state; },
    get registration() { return reg; },
    get debugInfo() { return { enabled, startedAt, lastError, reg: !!reg, state, install: history_.join(">") }; },
    safe,
    check: () => check(true),
    apply,
    getVersion,
    onChange(f) { listeners.push(f); },
  };
})();
