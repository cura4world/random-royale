// 친구 대결 연결 (PeerJS = WebRTC). 따로 서버를 두지 않고 두 폰이 직접 연결한다.
//
//  - PeerJS 라이브러리는 "친구와 대결"을 누를 때만 불러온다 (혼자 하기에는 영향 없음).
//  - 방 코드 5글자 → PeerJS 아이디 PREFIX + 코드. PeerJS 공개 서버는 "서로 찾기(신호 교환)"에만 쓰고,
//    연결된 뒤 게임 데이터는 두 폰이 직접(안 되면 TURN 중계 서버를 거쳐) 주고받는다.
//  - 중계(TURN)는 무료 한도(월 500MB)가 작아서 꼭 필요할 때만 쓴다:
//    방장은 항상 직접 연결만, 친구 폰도 먼저 직접 연결을 7초 시도하고, 안 될 때만 Metered 에서 TURN 정보를 받아 다시 연결한다.
//    (한쪽만 중계를 써도 연결된다.) 대결 중 끊겨서 8초 넘게 직접 연결로 못 돌아와도 중계로 바꾼다.
//  - 0.5초마다 신호(ping)를 주고받아 응답 시간을 재고, 3초 동안 아무것도 안 오면 '기다리는 중',
//    20초가 넘으면 '끊김'. 상대 폰(guest)은 끊기면 2초마다 다시 연결을 시도한다.
//  - 테스트: 주소 끝에 ?lag=200 을 붙이면 이 폰이 보내는 데이터를 0.2초씩 늦춘다 (느린 연결 흉내).
//    ?debug=1 일 때 콘솔에서 NET.debugCut(초) = 그동안 주고받기를 막는다 (잠깐 끊김 흉내),
//    NET.debugDrop() = 지금 연결을 닫는다 (다시 연결하는지 확인).
//    ?relay=1 = 친구 폰이 처음부터 중계로만 연결 (TURN 시험용, 중계 사용량이 든다).
//    ?debug=1&direct=fail = 첫 직접 연결을 일부러 실패시켜 7초 뒤 중계로 넘어가는지 확인.
//
//   await NET.host()           방 만들기 → 코드
//   await NET.join(code)       코드로 입장
//   NET.send({ t: '종류', ... })
//   NET.handle(scene, { 종류: (msg) => {...} })   그 화면이 끝나면 자동으로 해제
//   NET.onStatus(scene, (status) => {...})        'ok' | 'waiting' | 'away' | 'lost' | 'bye'
//   NET.close()                나가기
const NET = (() => {
  const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
  const PREFIX = 'randomroyale-v1-';
  const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // 헷갈리는 0·O·1·I·L 은 뺐다
  const CODE_LEN = 5;
  const PROTO = 5; // 주고받는 데이터 모양이 바뀌면 올린다 (2: 이름·전적, 시작 연출 / 3: 탑 3개·연장전·덱 8장 순환·새 카드 상태 / 4: 감정 표현 emo / 5: 주문 카드 sp·멈춤 상태)
  const PING_MS = 500;
  const WAIT_MS = 3000;
  const LOST_MS = 20000;
  const RETRY_MS = 2000;
  const CONNECT_TIMEOUT_MS = 15000;
  const DIRECT_MS = 7000;          // 직접 연결을 이만큼 기다려 보고 안 되면 중계로
  const RELAY_SWITCH_MS = 8000;    // 대결 중 끊긴 채 이만큼 지나면 중계로 바꿔 다시 연결
  const FORCE_RELAY = new URLSearchParams(location.search).get('relay') === '1';
  // 테스트(?debug=1&direct=fail): 첫 직접 연결을 일부러 실패시켜 중계로 넘어가는지 확인
  const FAIL_DIRECT = CONFIG.DEBUG && new URLSearchParams(location.search).get('direct') === 'fail';
  const LAG = Math.max(0, +(new URLSearchParams(location.search).get('lag') || 0));

  let peer = null;
  let conn = null;
  let role = null;           // 'host' | 'guest'
  let code = null;
  let token = null;          // 이번 대결의 비밀 번호 (끊겼다 다시 붙을 때 같은 친구인지 확인)
  let started = false;       // 인사(hello)를 주고받아 대결이 시작됐나
  let lastRecv = 0;
  let status = 'idle';
  let rtt = 0;
  let route = '';            // '직접' | '중계'
  let oppHidden = false;     // 친구가 화면을 나갔나 (앱 전환, 화면 꺼짐)
  let oppName = '';          // 친구 이름 (닉네임)
  let oppId = '';            // 친구 폰 번호 (친구별 전적)
  let oppHiddenAt = 0;
  let timer = null;
  let lastRetry = 0;
  let lastStats = 0;
  let pendingJoin = null;
  let lagUntil = 0;
  let loading = null;
  let cutUntil = 0;          // 테스트: 이 시각까지 주고받기를 막음
  let relay = false;         // 이 폰이 TURN 정보를 넣고 연결했나
  let turnPromise = null;
  let waitingSince = 0;
  const bytes = { sent: 0, recv: 0 }; // 주고받은 데이터 양 (중계 사용량 가늠용)
  const handlers = {};       // 종류 → { fn, scene }
  const queue = [];          // 아직 받을 화면이 없는 메시지
  const statusFns = new Set();

  // 두 폰의 게임 파일이 같은지 (유닛 목록·숫자가 다르면 화면이 어긋난다)
  function versionKey() {
    const str = JSON.stringify([PROTO, UNITS, CONFIG.MERGE, CONFIG.TOWER, CONFIG.MATCH_SECONDS, CONFIG.LAYOUT,
      CONFIG.DOUBLE_ENERGY_AT, CONFIG.OVERTIME_SECONDS, CONFIG.UNIT_SIZE, CONFIG.ENERGY_MAX, CONFIG.ENERGY_START, CONFIG.ENERGY_PER_SECOND,
      CONFIG.HAND_SIZE, CONFIG.DECK_SIZE, CONFIG.DRAFT_ROUNDS, CONFIG.DRAFT_CHOICES, CONFIG.DRAFT_PICKS]);
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  function load() {
    if (window.Peer) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = LIB;
      s.onload = () => res();
      s.onerror = () => { loading = null; rej(new Error('lib')); };
      document.head.appendChild(s);
    });
    return loading;
  }

  function makeCode() {
    let c = '';
    const buf = new Uint32Array(CODE_LEN);
    crypto.getRandomValues(buf);
    for (let i = 0; i < CODE_LEN; i++) c += CODE_CHARS[buf[i] % CODE_CHARS.length];
    return c;
  }

  function cleanCode(text) {
    return String(text || '').toUpperCase().split('').filter((ch) => CODE_CHARS.includes(ch)).join('').slice(0, CODE_LEN);
  }

  // 처음에는 STUN(내 공개 주소 알아내기)만 → 직접 연결. PeerJS 기본 TURN 은 쓰지 않는다.
  function peerOptions() {
    return { debug: 1, config: { iceServers: CONFIG.NET.STUN_SERVERS.slice() } };
  }

  // Metered 에서 TURN 접속 정보 받기 (필요할 때 한 번만)
  function getTurn() {
    if (turnPromise) return turnPromise;
    const T = CONFIG.NET.TURN_API;
    if (!T || !T.url || !T.apiKey) return Promise.resolve(null);
    turnPromise = (async () => {
      const ctrl = new AbortController();
      const to = setTimeout(() => ctrl.abort(), 6000);
      try {
        const r = await fetch(T.url + '?apiKey=' + encodeURIComponent(T.apiKey), { signal: ctrl.signal, cache: 'no-store' });
        const list = await r.json();
        return Array.isArray(list) && list.length ? list : null;
      } catch (e) {
        return null;
      } finally {
        clearTimeout(to);
      }
    })();
    turnPromise.then((v) => { if (!v) turnPromise = null; }); // 실패했으면 다음에 다시 받기
    return turnPromise;
  }

  // 이 폰의 연결 설정에 TURN 을 더한다 (이후 새로 만드는 연결부터 적용)
  async function useTurn(only = false) {
    const turn = await getTurn();
    if (!turn || !peer) return false;
    peer.options.config = { iceServers: CONFIG.NET.STUN_SERVERS.concat(turn) };
    if (only) peer.options.config.iceTransportPolicy = 'relay';
    relay = true;
    return true;
  }

  function openPeer(id) {
    return new Promise((res, rej) => {
      const p = id ? new Peer(id, peerOptions()) : new Peer(peerOptions());
      let opened = false;
      const to = setTimeout(() => { if (!opened) { p.destroy(); rej(Object.assign(new Error('timeout'), { type: 'timeout' })); } }, CONNECT_TIMEOUT_MS);
      p.on('open', () => { opened = true; clearTimeout(to); res(p); });
      p.on('error', (e) => {
        if (!opened) { clearTimeout(to); p.destroy(); rej(e); return; }
        onPeerError(e);
      });
      // 신호 교환 서버와의 연결만 끊긴 것 (게임 데이터 연결은 그대로일 수 있음) → 다시 붙기
      p.on('disconnected', () => { if (peer === p && !p.destroyed) setTimeout(() => { if (peer === p && !p.destroyed && p.disconnected) p.reconnect(); }, 1000); });
    });
  }

  function onPeerError(e) {
    // 입장하려는 방이 없을 때 PeerJS 는 연결이 아니라 peer 쪽에 오류를 낸다
    if (pendingJoin) {
      const pj = pendingJoin;
      pendingJoin = null;
      clearTimeout(pj.timer);
      pj.rej(e);
    }
  }

  // ---------------- 방 만들기 / 입장 ----------------
  async function host() {
    close(true);
    await load();
    role = 'host';
    token = makeCode() + makeCode();
    for (let i = 0; i < 5; i++) {
      const c = makeCode();
      try {
        peer = await openPeer(PREFIX + c);
        code = c;
        break;
      } catch (e) {
        if (e.type !== 'unavailable-id') throw e; // 같은 코드가 이미 쓰이는 중이면 다른 코드로
      }
    }
    if (!peer) throw new Error('no-code');
    peer.on('connection', (c) => {
      const meta = c.metadata || {};
      // 대결이 시작된 뒤에는 같은 친구(비밀 번호가 같은 연결)만 다시 받는다
      if (started && meta.token !== token) {
        c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); });
        return;
      }
      adopt(c);
    });
    startTimer();
    return code;
  }

  // onRelay: 직접 연결이 안 돼서 중계로 다시 시도할 때 부른다 (화면 안내용)
  async function join(rawCode, onRelay) {
    close(true);
    await load();
    role = 'guest';
    code = cleanCode(rawCode);
    peer = await openPeer();
    startTimer();
    if (FORCE_RELAY && await useTurn(true)) {
      await connectToHost(CONNECT_TIMEOUT_MS);
      return code;
    }
    try {
      if (FAIL_DIRECT) peer.options.config = { iceServers: [], iceTransportPolicy: 'relay' }; // 후보가 없어 직접 연결 불가
      await connectToHost(DIRECT_MS);
    } catch (e) {
      // 방이 없음·버전 다름·이미 찬 방은 중계로 해도 안 되므로 그대로 알린다
      if (['peer-unavailable', 'version', 'full'].includes(e.type)) throw e;
      if (onRelay) onRelay();
      if (!(await useTurn())) throw e;
      await connectToHost(CONNECT_TIMEOUT_MS);
    }
    return code;
  }

  function connectToHost(ms) {
    return new Promise((res, rej) => {
      const c = peer.connect(PREFIX + code, { reliable: true, serialization: 'json', metadata: { token } });
      pendingJoin = {
        res, rej,
        timer: setTimeout(() => {
          if (!pendingJoin) return;
          pendingJoin = null;
          try { c.close(); } catch (e) { /* 이미 닫힘 */ }
          rej(Object.assign(new Error('timeout'), { type: 'timeout' }));
        }, ms),
      };
      adopt(c);
    });
  }

  function adopt(c) {
    c.on('open', () => {
      if (conn && conn !== c) { try { conn.close(); } catch (e) { /* 이미 닫힘 */ } }
      conn = c;
      if (!started) lastRecv = performance.now(); // 대결 중 다시 붙은 것은 실제 데이터가 와야 '받음'으로 친다
      if (role === 'guest') rawSend({ t: 'hello', proto: PROTO, ver: versionKey(), token, name: PROFILE.name(), pid: PROFILE.id() });
    });
    c.on('data', (m) => { if (c === conn) onData(m); });
    c.on('close', () => { if (c === conn) { conn = null; tick(); } });
    c.on('error', () => { /* close 에서 처리 */ });
  }

  // ---------------- 받기 ----------------
  function onData(m) {
    if (!m || typeof m !== 'object') return;
    if (performance.now() < cutUntil) return; // 테스트: 끊김 흉내
    bytes.recv += JSON.stringify(m).length;
    lastRecv = performance.now();
    switch (m.t) {
      case 'ping': rawSend({ t: 'pong', ts: m.ts }); return;
      case 'pong': {
        const sample = performance.now() - m.ts;
        rtt = rtt ? rtt * 0.8 + sample * 0.2 : sample;
        return;
      }
      case 'hello':
        if (m.ver !== versionKey()) {
          if (role === 'host') rawSend({ t: 'hello', proto: PROTO, ver: versionKey() });
          setStatus('version');
          if (pendingJoin) { const pj = pendingJoin; pendingJoin = null; clearTimeout(pj.timer); pj.rej(Object.assign(new Error('version'), { type: 'version' })); }
          return;
        }
        oppName = String(m.name || '').slice(0, 8);
        oppId = String(m.pid || '').slice(0, 24);
        if (role === 'host') {
          rawSend({ t: 'hello', proto: PROTO, ver: versionKey(), token, name: PROFILE.name(), pid: PROFILE.id() });
          started = true;
        } else {
          token = m.token;
          started = true;
          if (pendingJoin) { const pj = pendingJoin; pendingJoin = null; clearTimeout(pj.timer); pj.res(); }
        }
        oppHidden = false;
        setStatus('ok');
        return;
      case 'vis':
        oppHidden = !!m.h;
        oppHiddenAt = performance.now();
        tick();
        return;
      case 'bye':
        setStatus('bye');
        return;
      case 'full':
        if (pendingJoin) { const pj = pendingJoin; pendingJoin = null; clearTimeout(pj.timer); pj.rej(Object.assign(new Error('full'), { type: 'full' })); }
        return;
      default:
        dispatch(m);
    }
  }

  function dispatch(m) {
    const h = handlers[m.t];
    if (h) { h.fn(m); return; }
    // 받을 화면이 아직 없음: 잠깐 모아 둔다 (상태 's' 는 가장 최근 것만)
    if (m.t === 's') {
      const i = queue.findIndex((q) => q.t === 's');
      if (i >= 0) queue.splice(i, 1);
    }
    queue.push(m);
    if (queue.length > 100) queue.shift();
  }

  function handle(scene, map) {
    Object.entries(map).forEach(([t, fn]) => { handlers[t] = { fn, scene }; });
    scene.events.once('shutdown', () => {
      Object.keys(map).forEach((t) => { if (handlers[t] && handlers[t].scene === scene) delete handlers[t]; });
    });
    // 모아 둔 메시지 중 이 화면이 받는 것 전달
    for (let i = 0; i < queue.length;) {
      const m = queue[i];
      if (map[m.t]) { queue.splice(i, 1); map[m.t](m); } else i++;
    }
  }

  function clearQueue(types) {
    for (let i = queue.length - 1; i >= 0; i--) if (!types || types.includes(queue[i].t)) queue.splice(i, 1);
  }

  function onStatus(scene, fn) {
    statusFns.add(fn);
    scene.events.once('shutdown', () => statusFns.delete(fn));
  }

  function setStatus(s) {
    if (status === s) return;
    status = s;
    statusFns.forEach((fn) => fn(s));
  }

  // ---------------- 보내기 ----------------
  function rawSend(m) {
    if (!conn || !conn.open) return false;
    if (performance.now() < cutUntil) return false; // 테스트: 끊김 흉내
    bytes.sent += JSON.stringify(m).length;
    if (!LAG) { conn.send(m); return true; }
    // 느린 연결 흉내: 순서는 지키면서 LAG(±20%) 만큼 늦게
    const c = conn;
    const at = Math.max(lagUntil, performance.now() + LAG * (0.8 + Math.random() * 0.4));
    lagUntil = at;
    setTimeout(() => { if (c.open) c.send(m); }, at - performance.now());
    return true;
  }

  function send(m) {
    return rawSend(m);
  }

  // ---------------- 0.5초마다: 신호, 상태 판단, 다시 연결 ----------------
  function startTimer() {
    if (timer) return;
    timer = setInterval(tick, PING_MS);
  }

  function tick() {
    if (!peer) return;
    const now = performance.now();
    if (conn && conn.open) rawSend({ t: 'ping', ts: now });
    if (!started) return;
    if (status === 'lost' || status === 'bye' || status === 'version') return;

    const silent = now - lastRecv;
    let s = 'ok';
    if (oppHidden) s = 'away';
    if (!conn || !conn.open || silent > WAIT_MS) s = 'waiting';
    if (silent > LOST_MS || (oppHidden && now - oppHiddenAt > LOST_MS)) s = 'lost';
    setStatus(s);
    if (s === 'waiting') { if (!waitingSince) waitingSince = now; } else waitingSince = 0;
    // 직접 연결로 못 돌아오면(예: 와이파이 → 데이터로 바뀜) 친구 폰은 중계를 더해 다시 연결
    if (s === 'waiting' && role === 'guest' && !relay && now - waitingSince > RELAY_SWITCH_MS) useTurn();

    // 끊겼으면 다시 붙기: 상대 폰이 방장에게 연결을 다시 건다
    if ((s === 'waiting') && now - lastRetry > RETRY_MS) {
      lastRetry = now;
      if (peer.disconnected && !peer.destroyed) peer.reconnect();
      if (role === 'guest' && !peer.disconnected && (!conn || !conn.open || silent > WAIT_MS * 2)) {
        adopt(peer.connect(PREFIX + code, { reliable: true, serialization: 'json', metadata: { token } }));
      }
    }
    if (conn && conn.open && now - lastStats > 4000) {
      lastStats = now;
      readRoute();
    }
  }

  // 직접 연결인지 TURN 중계인지 (화면 구석에 표시)
  async function readRoute() {
    try {
      const pc = conn && conn.peerConnection;
      if (!pc) return;
      const stats = await pc.getStats();
      let pair = null;
      stats.forEach((r) => {
        if (r.type === 'transport' && r.selectedCandidatePairId) pair = stats.get(r.selectedCandidatePairId);
      });
      if (!pair) stats.forEach((r) => { if (r.type === 'candidate-pair' && r.state === 'succeeded' && (r.nominated || r.selected)) pair = pair || r; });
      if (!pair) return;
      const local = stats.get(pair.localCandidateId);
      const remote = stats.get(pair.remoteCandidateId);
      const relay = (local && local.candidateType === 'relay') || (remote && remote.candidateType === 'relay');
      route = relay ? '중계' : '직접';
    } catch (e) { /* 표시만 못 할 뿐 */ }
  }

  // 화면을 나가면(앱 전환, 화면 꺼짐) 친구에게 알린다 → 전투가 잠깐 멈춘다
  document.addEventListener('visibilitychange', () => {
    if (!peer) return;
    rawSend({ t: 'vis', h: document.hidden });
    if (!document.hidden) {
      lastRetry = 0;
      if (peer.disconnected && !peer.destroyed) peer.reconnect();
      tick();
    }
  });
  // 창을 닫거나 새로고침하면 바로 "나갔어요"를 알린다
  window.addEventListener('pagehide', () => { if (conn && conn.open) { try { conn.send({ t: 'bye' }); } catch (e) { /* 닫히는 중 */ } } });

  function close(silent = false) {
    if (!silent && conn && conn.open) { try { conn.send({ t: 'bye' }); } catch (e) { /* 이미 닫힘 */ } }
    clearInterval(timer);
    timer = null;
    const p = peer;
    const c = conn;
    peer = null;
    conn = null;
    // bye 가 먼저 나가도록 조금 뒤에 닫는다
    setTimeout(() => { try { if (c) c.close(); } catch (e) { /* 이미 닫힘 */ } try { if (p) p.destroy(); } catch (e) { /* 이미 닫힘 */ } }, silent ? 0 : 300);
    if (pendingJoin) { clearTimeout(pendingJoin.timer); pendingJoin = null; }
    role = null;
    code = null;
    token = null;
    started = false;
    oppHidden = false;
    rtt = 0;
    route = '';
    relay = false;
    oppName = '';
    oppId = '';
    waitingSince = 0;
    bytes.sent = 0;
    bytes.recv = 0;
    status = 'idle';
    queue.length = 0;
  }

  // 테스트 도우미 (?debug=1 일 때만)
  function debugCut(sec) {
    if (!CONFIG.DEBUG) return;
    cutUntil = performance.now() + sec * 1000;
  }
  function debugDrop() {
    if (!CONFIG.DEBUG || !conn) return;
    try { conn.peerConnection.close(); } catch (e) { /* 이미 닫힘 */ }
    try { conn.close(); } catch (e) { /* 이미 닫힘 */ }
  }

  return {
    load, host, join, send, handle, onStatus, close, cleanCode, clearQueue, debugCut, debugDrop,
    CODE_LEN,
    get role() { return role; },
    get code() { return code; },
    get active() { return !!peer && started; },
    get status() { return status; },
    get rtt() { return Math.round(rtt); },
    get route() { return route; },
    get lag() { return LAG; },
    get relay() { return relay; },
    get oppName() { return oppName; },
    get oppId() { return oppId; },
    get bytes() { return { sent: bytes.sent, recv: bytes.recv }; },
    // 방 링크 (카톡으로 보내면 눌러서 바로 입장)
    roomLink(c = code) { return location.origin + location.pathname + '?room=' + c; },
  };
})();

// 친구 대결 중 화면이 꺼지지 않게 (Wake Lock). 아이폰은 iOS 16.4 이상 Safari 에서 된다.
// Wake Lock 이 없거나 안 되는 경우(옛 iOS, 홈 화면 앱의 일부 버전)는 소리 없는 아주 작은 영상을 반복 재생해서 막는다.
const KEEPAWAKE = (() => {
  let want = false;
  let lock = null;
  let video = null;
  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);

  async function request() {
    if (!('wakeLock' in navigator)) return false;
    try {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
      return true;
    } catch (e) {
      return false;
    }
  }

  function startVideo() {
    if (video) { video.play().catch(() => {}); return; }
    video = document.createElement('video');
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.muted = true;
    video.loop = true;
    video.src = 'assets/keepawake.mp4';
    video.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0.01;pointer-events:none;';
    document.body.appendChild(video);
    video.play().catch(() => {});
  }

  async function on() {
    want = true;
    const ok = await request();
    if (!ok || (isIOS && standalone)) startVideo(); // 아이폰 홈 화면 앱은 Wake Lock 이 듣지 않는 버전이 있어 함께 쓴다
  }

  function off() {
    want = false;
    if (lock) { lock.release().catch(() => {}); lock = null; }
    if (video) { video.pause(); video.remove(); video = null; }
  }

  // 화면을 나갔다 오면 Wake Lock 이 풀리므로 다시 건다
  document.addEventListener('visibilitychange', () => {
    if (want && !document.hidden) {
      if (!lock) request();
      if (video) video.play().catch(() => {});
    }
  });

  return { on, off, get active() { return want; } };
})();
