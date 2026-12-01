// 혼자 하기 진행 저장 (트로피, 골드, 연 카드와 레벨, 받은 트로피 길 보상, 전적).
// 이 폰의 이 브라우저(또는 설치한 앱)에만 저장된다. 서버는 없다.
//
//   localStorage 'rr.progress'      지금 진행 (한 덩어리 JSON, v = 저장 버전)
//   localStorage 'rr.progress.bak'  바로 앞 진행 (쓰기 직전에 옮겨 둠). 지금 것이 깨졌으면 이것으로 되살린다
//
// 닉네임·playerId·친구별 전적·소리·진동·사용법 본 것은 예전 키(rr.nickname 등)를 그대로 쓴다.
//
// 진행 백업 코드: 진행을 짧은 글자로 만든 것(점검 숫자 포함). 설정 창에서 복사하고, 다른 날 넣어서 되살린다.
//   예: RR1-0-0-12C-111000-0-0-0-0-0-3K9QZ1   (형식은 아래 encode 참고)
const PROGRESS = (() => {
  const KEY = 'rr.progress';
  const BAK = 'rr.progress.bak';
  const V = 1; // 저장 버전. 모양이 바뀌면 올리고 MIGRATE 에 옮기는 방법을 적는다
  const VETERAN_GOLD = 300; // 이미 해 온 사람에게 한 번 주는 골드

  // 버전 옮기기: MIGRATE[n](s) 가 v n 을 v n+1 로 바꾼다. 예) 2: (s) => ({ ...s, v: 2, 새칸: 0 })
  const MIGRATE = {};

  let state = null;
  let notes = []; // 이번에 불러오며 생긴 일 (로비가 한 번 보여 준다): 'restored', 'veteran', 'fresh'

  function today() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function fresh() {
    const cards = {};
    CONFIG.START_CARDS.forEach((k) => { cards[k] = 1; });
    return { v: V, trophies: 0, best: 0, gold: 0, cards, road: [], solo: { w: 0, l: 0, d: 0 }, daily: '', created: Date.now() };
  }

  const int = (v, lo, hi, def = lo) => {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def;
  };

  // 숫자 범위 검사와 고치기 (음수 골드, 레벨 6, 모르는 카드 등)
  function sanitize(s) {
    const o = fresh();
    o.created = int(s.created, 0, 8.64e15, Date.now());
    o.trophies = int(s.trophies, 0, 99999);
    o.best = Math.max(o.trophies, int(s.best, 0, 99999));
    o.gold = int(s.gold, 0, 9999999);
    const known = new Set(CONFIG.CARD_UNLOCKS.map((c) => c.key));
    if (s.cards && typeof s.cards === 'object') {
      for (const [k, lv] of Object.entries(s.cards)) if (known.has(k)) o.cards[k] = int(lv, 1, CONFIG.LEVEL_MAX, 1);
    }
    CONFIG.START_CARDS.forEach((k) => { if (!o.cards[k]) o.cards[k] = 1; });
    const steps = new Set(CONFIG.ROAD.map((r) => r.at));
    o.road = Array.isArray(s.road) ? [...new Set(s.road.map((x) => int(x, 0, 99999, -1)))].filter((x) => steps.has(x)).sort((a, b) => a - b) : [];
    const so = s.solo || {};
    o.solo = { w: int(so.w, 0, 1e7), l: int(so.l, 0, 1e7), d: int(so.d, 0, 1e7) };
    o.daily = typeof s.daily === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.daily) ? s.daily : '';
    if (s.veteran) o.veteran = true;
    return o;
  }

  // 글자 → 진행. 깨졌으면 null
  function parse(raw) {
    if (!raw) return null;
    try {
      let s = JSON.parse(raw);
      if (!s || typeof s !== 'object' || !Number.isFinite(s.v)) return null;
      if (s.v > V) return null; // 더 새 버전 앱이 쓴 것: 건드리지 않는다
      while (s.v < V) {
        if (!MIGRATE[s.v]) return null;
        s = MIGRATE[s.v](s);
      }
      return sanitize(s);
    } catch (e) {
      return null;
    }
  }

  function read(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function load() {
    notes = [];
    const raw = read(KEY);
    let s = parse(raw);
    if (!s) {
      // 깨졌거나 지금 것만 없어졌다 → 바로 앞 것(bak)으로
      s = parse(read(BAK));
      if (s) notes.push('restored');
    }
    if (!s) {
      s = fresh();
      notes.push('fresh');
      // 진행 저장이 생기기 전부터 해 온 사람 (친구 대결 기록이나 사용법 본 기록이 있음) → 골드 한 번
      const records = SETTINGS.get('records', {}) || {};
      const veteran = Object.keys(records).length > 0 || SETTINGS.get('seenHowTo', false);
      if (veteran) {
        s.gold += VETERAN_GOLD;
        s.veteran = true;
        notes.push('veteran');
      }
      state = s;
      save();
      return;
    }
    state = s;
    if (raw !== JSON.stringify(s)) save(); // 고친 곳이 있으면 고친 모양으로 다시 저장
  }

  function save() {
    try {
      const cur = read(KEY);
      if (cur && parse(cur)) localStorage.setItem(BAK, cur); // 쓰기 직전 값을 bak 으로
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false; // 저장 공간이 없거나 막힘: 게임은 계속
    }
  }

  function get() {
    if (!state) load();
    return state;
  }

  // ---------------- 읽기 도우미 ----------------
  function unlocked(key) { return !!get().cards[key]; }
  function level(key) { return get().cards[key] || 0; }
  function cardCount() { return Object.keys(get().cards).length; }

  // 지금 아레나 (트로피 기준)
  function arena(trophies = get().trophies) {
    let a = CONFIG.ARENAS[0];
    for (const x of CONFIG.ARENAS) if (trophies >= x.from) a = x;
    return a;
  }

  // 다음에 받을 트로피 길 칸 (없으면 null)
  function nextRoad(trophies = get().trophies) {
    return CONFIG.ROAD.find((r) => r.at > trophies) || null;
  }

  // 카드 이름 (UNITS 에 아직 없는 새 카드는 CARD_UNLOCKS 의 이름)
  function cardName(key) {
    if (UNITS[key]) return UNITS[key].name;
    const c = CONFIG.CARD_UNLOCKS.find((x) => x.key === key);
    return c ? c.name || key : key;
  }

  // ---------------- 진행 백업 코드 ----------------
  // 형식: RR1-트로피-최고-골드-카드-길-승-패-무-날짜-점검   (숫자는 36진법 대문자)
  //   카드 = CARD_UNLOCKS 순서대로 레벨 한 글자씩 (0 = 안 열림). 새 카드는 뒤에 붙으므로 옛 코드도 그대로 읽힌다
  //   길   = 받은 트로피 길 칸을 ROAD 순서의 비트로
  //   날짜 = 하루 첫 승 날짜 YYYYMMDD (없으면 0)
  //   점검 = 앞부분 글자의 FNV 해시 (한 글자라도 틀리면 거절)
  function hash(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36).toUpperCase().padStart(7, '0');
  }

  function encode(s = get()) {
    const b36 = (n) => Math.max(0, Math.floor(n)).toString(36).toUpperCase();
    const cards = CONFIG.CARD_UNLOCKS.map((c) => String(s.cards[c.key] || 0)).join('').replace(/0+$/, '') || '0';
    let mask = 0n;
    CONFIG.ROAD.forEach((r, i) => { if (s.road.includes(r.at)) mask |= 1n << BigInt(i); });
    const date = s.daily ? s.daily.replace(/-/g, '') : '0';
    const body = ['RR1', b36(s.trophies), b36(s.best), b36(s.gold), cards, mask.toString(36).toUpperCase(), b36(s.solo.w), b36(s.solo.l), b36(s.solo.d), b36(Number(date))].join('-');
    return body + '-' + hash(body);
  }

  // 코드 → 진행. 틀리면 null
  function decode(code) {
    const c = String(code || '').toUpperCase().replace(/[^0-9A-Z-]/g, '');
    const parts = c.split('-');
    if (parts.length !== 11 || parts[0] !== 'RR1') return null;
    const body = parts.slice(0, 10).join('-');
    if (hash(body) !== parts[10]) return null;
    const n = (x) => (/^[0-9A-Z]+$/.test(x) ? parseInt(x, 36) : NaN);
    const vals = [1, 2, 3, 6, 7, 8, 9].map((i) => n(parts[i]));
    if (vals.some((v) => !Number.isFinite(v))) return null;
    if (!/^[0-5]+$/.test(parts[4])) return null;
    const cards = {};
    CONFIG.CARD_UNLOCKS.forEach((u, i) => { const lv = +(parts[4][i] || 0); if (lv) cards[u.key] = lv; });
    let mask;
    try { mask = parts[5].split('').reduce((a, ch) => a * 36n + BigInt(parseInt(ch, 36)), 0n); } catch (e) { return null; }
    const road = CONFIG.ROAD.filter((r, i) => (mask >> BigInt(i)) & 1n).map((r) => r.at);
    const d = String(vals[6]);
    const daily = d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : '';
    return sanitize({ v: V, trophies: vals[0], best: vals[1], gold: vals[2], cards, road, solo: { w: vals[3], l: vals[4], d: vals[5] }, daily, created: Date.now(), veteran: true });
  }

  // 코드를 넣어 지금 진행을 덮어쓴다 (bak 에는 덮어쓰기 전 진행이 남는다)
  function importCode(code) {
    const s = decode(code);
    if (!s) return false;
    get();
    state = s;
    save();
    return true;
  }

  // 브라우저가 저장소를 함부로 지우지 않게 요청 (허락 창 없이 처리되는 경우가 많다)
  function persist() {
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    } catch (e) { /* 지원 안 함 */ }
  }

  // 이번 실행에서 생긴 일을 한 번만 꺼내 간다
  function takeNotes() {
    get();
    const n = notes;
    notes = [];
    return n;
  }

  return {
    get, load, save, unlocked, level, cardCount, arena, nextRoad, cardName, encode, decode, importCode, persist, takeNotes, today,
    VETERAN_GOLD, KEY, BAK,
  };
})();
