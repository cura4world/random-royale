// 자동 대전 도구 — 헤드리스 크롬으로 게임을 열고 컴퓨터끼리 빠르게 여러 판을 돌린다.
//
//   node tools/sim/run.mjs seeded [--out 파일] [--twice]
//       고정 씨앗 90판 (보통 대 보통 60 + 초보 흉내 대 쉬움 30). --twice 는 같은 창에서 한 번 더 돌려 똑같은지 확인
//   node tools/sim/run.mjs rates [--pairs 250] [--seed 1] [--sides normal:normal] [--levels 1:1] [--out 파일]
//       유닛별 승률표: 덱 쌍을 뽑아 자리를 바꿔 두 번씩 (pairs 250 = 500판)
//   (seeded · rates 공통) --pool 키,키,…  나올 카드를 줄인다 (예: 예전 6장만으로 옛 기준과 비교)
//   node tools/sim/run.mjs compare <기준.json> <새것.json>
//       두 결과 파일을 판마다 비교 (브라우저 없이)
//
// 결과는 tools/sim/results/ 에 JSON 으로 저장된다(--out 으로 바꿀 수 있음).
// 필요한 것: Node 22 이상, Google Chrome. 게임 파일은 이 스크립트가 직접 띄운 작은 서버(빈 포트)로 연다.
// Phaser 는 CDN 에서 받으므로 인터넷이 연결돼 있어야 한다.
import { spawn, execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, statSync, createReadStream } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const RESULTS = path.join(HERE, 'results');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------- 인자 ----------------
const argv = process.argv.slice(2);
const cmd = argv[0];
const opt = (name, def) => {
  const i = argv.indexOf('--' + name);
  if (i < 0) return def;
  const v = argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};

function usage() {
  console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(0, 12).join('\n'));
  process.exit(1);
}

function gitHead() {
  try { return execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim() + (execSync('git status --porcelain js', { cwd: ROOT }).toString().trim() ? '+고침' : ''); } catch { return '?'; }
}

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

// ---------------- 비교 ----------------
function compare(fileA, fileB) {
  const A = JSON.parse(readFileSync(fileA, 'utf8'));
  const B = JSON.parse(readFileSync(fileB, 'utf8'));
  const ga = A.games || [];
  const gb = B.games || [];
  const fields = ['result', 'reason', 'hp', 'spawnedCards', 'merges', 'unitsLeft', 'steps', 'sig', 'deckA', 'deckB'];
  const diffs = [];
  const n = Math.max(ga.length, gb.length);
  for (let i = 0; i < n; i++) {
    const a = ga[i];
    const b = gb[i];
    if (!a || !b) { diffs.push({ i, why: a ? '새것에 없음' : '기준에 없음' }); continue; }
    const bad = fields.filter((f) => JSON.stringify(a[f]) !== JSON.stringify(b[f]));
    if (bad.length) diffs.push({ i, seed: a.seed, fields: bad, before: a.line, after: b.line });
  }
  console.log(`기준: ${path.basename(fileA)} (${A.commit || '?'}, ${ga.length}판)`);
  console.log(`새것: ${path.basename(fileB)} (${B.commit || '?'}, ${gb.length}판)`);
  if (!diffs.length) {
    console.log(`결과: 완전히 같음 — ${n}판 모두 승패·탑 체력·소환·합체·남은 유닛·걸음 수·끝 상태 지문(sig)이 같다`);
    return 0;
  }
  console.log(`결과: 다름 — ${diffs.length}/${n}판`);
  diffs.slice(0, 20).forEach((d) => console.log('  ', JSON.stringify(d)));
  if (diffs.length > 20) console.log(`   … ${diffs.length - 20}판 더`);
  return 2;
}

// ---------------- 작은 정적 서버 (빈 포트에 직접 띄움) ----------------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.wav': 'audio/wav', '.webmanifest': 'application/manifest+json' };

function serve(port) {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.resolve(ROOT, '.' + p);
    if (!file.startsWith(ROOT) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    createReadStream(file).pipe(res);
  });
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r(server)));
}

// 다른 프로그램이 쓰는 포트를 건드리지 않도록 비어 있는 번호를 고른다 (41000~48999)
const tryPort = (p) => new Promise((res) => { const s = net.createServer(); s.once('error', () => res(0)); s.listen(p, '127.0.0.1', () => s.close(() => res(p))); });
async function freePort() {
  let p = 0;
  while (!p) p = await tryPort(41000 + Math.floor(Math.random() * 8000));
  return p;
}

function chromePath() {
  const list = [process.env.CHROME, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
  const f = list.find((x) => existsSync(x));
  if (!f) throw new Error('크롬을 찾지 못했습니다. CHROME 환경 변수로 경로를 알려 주세요.');
  return f;
}

// ---------------- 브라우저에서 실행 ----------------
async function inBrowser(expression) {
  const webPort = await freePort();
  const server = await serve(webPort);
  const cdpPort = await freePort();
  const profile = path.join(os.tmpdir(), 'rr-sim-' + process.pid + '-' + Date.now());
  // --mute-audio: 시험 중 게임 음악이 PC 스피커로 나오지 않게 (꼭 유지)
  const chrome = spawn(chromePath(), ['--headless=new', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--disable-gpu', '--mute-audio', '--window-size=450,800', 'about:blank'], { stdio: 'ignore' });
  const cleanup = () => { try { chrome.kill(); } catch {} server.close(); setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch {} }, 500); };
  try {
    let list;
    for (let i = 0; i < 150; i++) {
      try { list = await (await fetch(`http://127.0.0.1:${cdpPort}/json`)).json(); if (list.find((t) => t.type === 'page')) break; } catch {}
      await sleep(200);
    }
    const ver = await (await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).json();
    // 빈 포트를 골랐지만 혹시 다른 기기(안드로이드 등)의 브라우저에 붙은 것이면 멈춘다
    if (ver['Android-Package'] || !/Headless/.test((ver.Browser || '') + (ver['User-Agent'] || ''))) throw new Error('내가 띄운 헤드리스 크롬이 아니라서 멈춤: ' + ver.Browser);
    const page = list.find((t) => t.type === 'page');
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    let id = 0;
    const pending = new Map();
    const errors = [];
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
      else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    };
    await new Promise((r) => (ws.onopen = r));
    const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
    const evaluate = async (expr) => {
      const r = await send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true, timeout: 3600000 });
      if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
      return r.result?.result?.value;
    };
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Page.navigate', { url: `http://127.0.0.1:${webPort}/?debug=1` });
    for (let i = 0; i < 150; i++) {
      await sleep(200);
      try { if (await evaluate(`return typeof game !== 'undefined' && game.scene.isActive('Title');`)) break; } catch {}
      if (i === 149) throw new Error('게임이 열리지 않았습니다 (인터넷 연결·Phaser CDN 확인)');
    }
    await evaluate(readFileSync(path.join(HERE, 'sim-lib.js'), 'utf8') + '\nreturn 1;');
    const pool = opt('pool', null);
    if (pool) await evaluate(`SIM.pool = ${JSON.stringify(String(pool).split(','))}; return 1;`);
    const value = await evaluate(expression);
    if (errors.length) console.log('브라우저 오류:', errors.slice(0, 5));
    ws.close();
    return value;
  } finally {
    cleanup();
  }
}

function save(file, data) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 1) + '\n');
  console.log('저장:', path.relative(process.cwd(), file));
}

// ---------------- 명령 ----------------
async function main() {
  if (cmd === 'compare') {
    if (!argv[1] || !argv[2]) usage();
    process.exit(compare(argv[1], argv[2]));
  }
  if (cmd === 'seeded') {
    const twice = !!opt('twice', false);
    const t0 = Date.now();
    const v = JSON.parse(await inBrowser(`
      const a = await SIM.seededBatch();
      const b = ${twice} ? await SIM.seededBatch() : null;
      return JSON.stringify({ a, same: b ? JSON.stringify(a) === JSON.stringify(b) : null });`));
    const commit = gitHead();
    const out = opt('out', path.join(RESULTS, `seeded-${commit}-${stamp()}.json`));
    const data = { kind: 'seeded', commit, made: new Date().toISOString(), games: v.a, summary: { normalVsNormal: summarizeNode(v.a.slice(0, 60)), naiveVsEasy: summarizeNode(v.a.slice(60)) } };
    save(path.resolve(out), data);
    console.log(`90판 ${((Date.now() - t0) / 1000).toFixed(1)}초 · 보통 대 보통 A승률 ${data.summary.normalVsNormal.A_rate} · 초보 흉내 대 쉬움 A승률 ${data.summary.naiveVsEasy.A_rate}`);
    if (twice) console.log('같은 창에서 두 번 돌린 결과:', v.same ? '완전히 같음' : '다름!');
    return;
  }
  if (cmd === 'rates') {
    const pairs = +opt('pairs', 250);
    const seed = +opt('seed', 1);
    const [sideA, sideB] = String(opt('sides', 'normal:normal')).split(':');
    const [lvA, lvB] = String(opt('levels', '1:1')).split(':').map(Number); // 카드 레벨 (아래:위)
    const t0 = Date.now();
    const v = JSON.parse(await inBrowser(`
      const games = await SIM.ratesBatch({ n: ${pairs}, seed: ${seed}, sideA: '${sideA}', sideB: '${sideB}', lvA: ${lvA}, lvB: ${lvB} });
      return JSON.stringify({ games, rates: SIM.unitRates(games), summary: SIM.summarize(games) });`));
    const commit = gitHead();
    const out = opt('out', path.join(RESULTS, `rates-${commit}-${stamp()}.json`));
    save(path.resolve(out), { kind: 'rates', commit, made: new Date().toISOString(), pairs, seed, sides: [sideA, sideB], summary: v.summary, rates: v.rates, games: v.games });
    console.log(`${v.games.length}판 ${((Date.now() - t0) / 1000).toFixed(1)}초 · 아래 자리 승률 ${v.summary.A_rate} · 탑 파괴로 끝난 판 ${v.summary.towerKO}`);
    console.log('유닛        덱에 있을 때 승률   (덱 수)   같은 카드 2장 승률 (덱 수)   낸 카드 수');
    for (const r of v.rates) {
      console.log(`  ${r.name.padEnd(8)}  ${String(r.winRate).padEnd(8)}  (${r.decks})   ${String(r.dupWinRate).padEnd(8)} (${r.dupDecks})   ${r.cardsPlayed}`);
    }
    return;
  }
  usage();
}

function summarizeNode(games) {
  const n = games.length;
  const w = games.filter((g) => g.result === 'win').length;
  const l = games.filter((g) => g.result === 'lose').length;
  return { games: n, A_win: w, B_win: l, draw: n - w - l, A_rate: n ? +(w / n).toFixed(3) : null };
}

main().catch((e) => { console.error('실패:', e.message); process.exit(1); });
