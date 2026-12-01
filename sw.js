---
# GitHub Pages(Jekyll)가 배포할 때 이 파일의 {{ }} 와 {% %} 를 채운다. 위아래 --- 줄과 이 줄은 결과에서 빠진다.
# 로컬 서버(serve.py)는 같은 자리를 이 PC의 파일 상태로 채운다. 손으로 고칠 버전 번호는 없다.
---
// 랜덤 로얄 서비스 워커: 게임 파일을 폰에 미리 저장해서 인터넷 없이도 열리고, 진짜 앱으로 설치되게 한다.
//
// 버전: 배포할 때마다 저절로 바뀐다 (커밋 번호 앞 7자리 + 배포 시각). 이 파일 내용이 바뀌면
//   브라우저가 "새 버전이 있다"고 알아채고 새 서비스 워커를 받는다.
// 업데이트 순서:
//   1. 앱을 열면 (그리고 앱으로 돌아올 때) 브라우저가 이 파일을 서버에서 새로 받아 본다.
//   2. 바뀌었으면 새 서비스 워커가 게임 파일 전부를 새 칸(캐시)에 받는다. 하나라도 못 받으면 이번 업데이트는
//      없던 일로 하고 옛 버전을 그대로 쓴다 (다음에 열 때 다시 시도).
//   3. 다 받으면 "기다림" 상태가 된다. 게임(js/pwa.js)이 로비처럼 안전한 화면일 때만 "바꿔"라고 알려 주고,
//      그때 새 버전으로 바뀌며 페이지를 새로 불러온다. 전투·친구 대결 중에는 절대 바꾸지 않는다.
// 파일 받기: 저장된 것이 있으면 그것을 (빠르고, 한 버전 안의 파일끼리 섞이지 않음),
//   없으면 인터넷에서 받아 저장한다. 저장소가 고장 나도 인터넷에서 받는 길은 늘 남아 있다.

const VERSION = '{{ site.github.build_revision | slice: 0, 7 }}-{{ site.time | date: "%Y%m%d-%H%M%S" }}';
const CACHE = 'rr-' + VERSION;

// 배포된 모든 파일 목록 (Jekyll 이 채움). 아래 KEEP 에 맞는 게임 파일만 미리 받는다.
const SITE_FILES = [
{% for f in site.static_files %}  {{ f.path | jsonify }},
{% endfor %}];
const KEEP = /^\/(index\.html|manifest\.json|favicon\.ico|(css|js|icons)\/.+\.(css|js|png)|assets\/(images|fonts|sounds)\/.+\.(webp|png|woff2|mp3|ogg)|assets\/keepawake\.mp4)$/;
// 목록이 비어 있어도(혹시 몰라) 이것들은 꼭 받는다. 나머지는 쓰일 때 저장된다.
const CORE = ['/index.html', '/manifest.json', '/css/style.css', '/js/pwa.js', '/js/install.js', '/js/inapp.js', '/js/main.js'];
// 다른 곳(CDN)에서 받는 라이브러리: 주소에 버전이 박혀 있어 내용이 안 바뀐다
const CDN = [
  'https://cdn.jsdelivr.net/npm/phaser@3.80.1/dist/phaser.min.js',
  'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js',
];
const CDN_HOST = 'cdn.jsdelivr.net';

const BASE = new URL('./', self.location).href; // 예: https://cura4world.github.io/random-royale/
const INDEX = BASE + 'index.html';
const local = (p) => BASE + p.replace(/^\//, '');

function precacheList() {
  const set = new Set(CORE.map(local));
  SITE_FILES.filter((p) => KEEP.test(p)).forEach((p) => set.add(local(p)));
  return [...set];
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 목록을 n 개씩 나눠 동시에 처리 (하나라도 실패하면 실패)
async function pool(items, n, fn) {
  let i = 0;
  const run = async () => { while (i < items.length) { const it = items[i++]; await fn(it); } };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, run));
}

// 서버에서 새로 받기 (브라우저 캐시와 GitHub 쪽 캐시를 건너뛰려고 주소 뒤에 버전을 붙인다). 실패하면 두 번 더.
async function fetchFresh(url) {
  const sameOrigin = url.startsWith(BASE);
  const req = sameOrigin
    ? new Request(url + (url.includes('?') ? '&' : '?') + '__v=' + encodeURIComponent(VERSION), { cache: 'reload' })
    : new Request(url, { mode: 'cors', cache: 'reload' });
  let err;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(req.clone ? req.clone() : req);
      if (res.ok) return res;
      err = new Error(res.status + ' ' + url);
    } catch (e) { err = e; }
    await sleep(600 * (i + 1));
  }
  throw err;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const list = precacheList();
    // 같은 곳의 파일은 하나라도 못 받으면 설치 실패 (옛 버전 유지). CDN 은 못 받아도 넘어간다.
    // 한꺼번에 다 받지 않고 6개씩 (느린 인터넷에서 연결이 몰려 끊기지 않게)
    try {
      await pool(list, 6, async (url) => cache.put(url, await fetchFresh(url)));
    } catch (e) {
      const msg = String((e && e.message) || e);
      (await self.clients.matchAll({ includeUncontrolled: true })).forEach((c) => c.postMessage({ type: 'INSTALL_FAILED', version: VERSION, error: msg }));
      throw e;
    }
    await Promise.all(CDN.map(async (url) => {
      try { await cache.put(url, await fetchFresh(url)); } catch (e) { /* 다음에 쓰일 때 저장 */ }
    }));
    // 처음 설치(이 앱에 서비스 워커가 아직 없음)면 기다리지 않는다. 업데이트면 게임이 "바꿔"라고 할 때까지 기다린다.
    if (!self.registration.active) self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('rr-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const d = event.data || {};
  if (d.type === 'SKIP_WAITING') self.skipWaiting();
  else if (d.type === 'VERSION' && event.ports[0]) event.ports[0].postMessage({ version: VERSION });
});

// 저장된 것 → 없으면 인터넷 (받으면 저장) → 인터넷도 안 되면 다른 버전 칸에 있던 것이라도
async function cacheFirst(request, key) {
  let cache = null;
  try {
    cache = await caches.open(CACHE);
    const hit = await cache.match(key || request);
    if (hit) return hit;
  } catch (e) { /* 저장소 고장: 인터넷으로 */ }
  try {
    const res = await fetch(request);
    if (cache && res.ok && (res.type === 'basic' || res.type === 'cors')) {
      cache.put(key || request, res.clone()).catch(() => {});
    }
    return res;
  } catch (e) {
    const any = await caches.match(key || request).catch(() => null);
    if (any) return any;
    throw e;
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 페이지 열기 (앱 아이콘, 방 코드 링크 ?room=… 포함): 주소 뒤 ? 는 빼고 index.html 하나로
  if (req.mode === 'navigate' && req.url.startsWith(BASE)) {
    const path = url.pathname.slice(new URL(BASE).pathname.length);
    if (path === '' || path === 'index.html') {
      event.respondWith(cacheFirst(req, INDEX).catch(() => fetch(req)));
    }
    return;
  }

  if (req.url.startsWith(BASE)) {
    if (url.search) return; // 주소 뒤에 ? 가 붙은 요청은 건드리지 않는다
    if (url.pathname.endsWith('/sw.js')) return;
    event.respondWith(cacheFirst(req).catch(() => fetch(req)));
    return;
  }

  // CDN 라이브러리 (Phaser, PeerJS): 주소가 버전별로 고정이라 저장해 두고 쓴다
  if (url.hostname === CDN_HOST) {
    event.respondWith(cacheFirst(req).catch(() => fetch(req)));
  }
  // 그 밖(친구 대결 연결 서버, TURN 등)은 손대지 않는다
});
