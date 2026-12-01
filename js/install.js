// "앱 설치" 버튼용. 로비(TitleScene)의 큰 설치 버튼과 설정 창이 이것을 쓴다.
//
//   안드로이드 크롬: 크롬이 "설치할 수 있다"는 신호(beforeinstallprompt)를 주면 버튼 한 번으로 설치 창.
//                   신호가 아직 없으면(이미 설치했거나 준비 중) ⋮ 메뉴로 설치하는 그림 안내.
//   삼성 인터넷:     신호가 오면 바로 설치 창, 안 오면 메뉴로 설치하는 안내 + "크롬에서 열기".
//   아이폰·아이패드: 설치 창을 띄울 수 없어서 "공유 → 홈 화면에 추가" 그림 안내.
//   이미 설치한 앱 안(전체 화면으로 실행)에서는 버튼을 숨긴다.
window.RR_INSTALL = (() => {
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isSamsung = /SamsungBrowser/i.test(ua);
  const isIOSOther = isIOS && /CriOS|FxiOS|EdgiOS|NAVER|KAKAOTALK/i.test(ua); // 아이폰의 사파리가 아닌 브라우저
  const standalone = window.matchMedia('(display-mode: fullscreen), (display-mode: standalone), (display-mode: minimal-ui)').matches ||
    navigator.standalone === true || document.referrer.startsWith('android-app://');
  const q = new URLSearchParams(location.search);
  // 카카오톡 등에서 크롬으로 넘어온 경우 (js/inapp.js 가 붙인 표시). 한 번 읽고 주소에서는 지운다.
  const fromInApp = q.get('from') === 'inapp';
  if (fromInApp) {
    q.delete('from');
    const qs = q.toString();
    try { history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash); } catch (e) { /* 그대로 */ }
  }

  const I = {
    prompt: null,          // 크롬(삼성 인터넷)이 준 설치 신호
    installed: false,      // 방금 이 화면에서 설치함
    standalone,
    isIOS,
    isAndroid,
    isSamsung,
    fromInApp,
    // 설치 버튼을 보여 줄지: 설치한 앱 안이 아니고, 설치할 길이 있을 때
    canShow() {
      if (I.standalone || I.installed) return false;
      return !!I.prompt || isIOS || isAndroid;
    },
    // 버튼을 누르면: 설치 창을 띄울 수 있으면 띄우고, 아니면 그림 안내
    async install() {
      const p = I.prompt;
      if (!p) { I.guide(); return false; }
      I.prompt = null;
      try {
        p.prompt();
        const choice = await p.userChoice;
        const ok = choice && choice.outcome === 'accepted';
        if (!ok) window.dispatchEvent(new Event('rr-installable'));
        return ok;
      } catch (e) {
        I.guide();
        return false;
      }
    },
    guide,
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // 크롬의 작은 안내 띠 대신 게임 안 버튼으로 설치
    I.prompt = e;
    window.dispatchEvent(new Event('rr-installable'));
  });
  window.addEventListener('appinstalled', () => {
    I.prompt = null;
    I.installed = true;
    window.dispatchEvent(new Event('rr-installable'));
  });

  // ---- 그림 안내 (게임 위 HTML 창) ----
  const ICON = {
    share: '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#5aa9ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="M7.5 7.5 12 3l4.5 4.5"/><path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2"/></svg>',
    add: '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#e8ebff" stroke-width="2" stroke-linecap="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/></svg>',
    dots: '<svg viewBox="0 0 24 24" width="30" height="30" fill="#e8ebff"><circle cx="12" cy="5" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="19" r="2.2"/></svg>',
    menu: '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#e8ebff" stroke-width="2.4" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
    phone: '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#ffd23f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 7v7M9 11l3 3 3-3"/></svg>',
    app: '<img src="icons/icon-192.png" width="34" height="34" alt="">',
  };
  const step = (n, icon, html) => `<li><span class="n">${n}</span><span class="i">${icon}</span><span class="x">${html}</span></li>`;

  function guide() {
    if (document.getElementById('rr-guide')) return;
    let title = '앱으로 설치하기';
    let steps = '';
    let extra = '';
    if (isIOS) {
      title = '홈 화면에 추가하기';
      steps = isIOSOther
        ? step(1, ICON.share, '<b>Safari</b>로 이 주소를 여세요<br><small>(크롬은 주소창 오른쪽 공유 버튼도 돼요)</small>') +
          step(2, ICON.share, '아래 가운데 <b>공유 버튼</b>을 누르고') +
          step(3, ICON.add, '<b>홈 화면에 추가</b> → 오른쪽 위 <b>추가</b>')
        : step(1, ICON.share, '화면 아래 가운데 <b>공유 버튼</b>을 누르세요<br><small>(안 보이면 화면을 살짝 아래로 내리세요)</small>') +
          step(2, ICON.add, '목록을 올려 <b>홈 화면에 추가</b>를 누르고') +
          step(3, ICON.app, '오른쪽 위 <b>추가</b> → 홈 화면의 <b>랜덤 로얄</b>로 여세요');
    } else if (isSamsung) {
      steps = step(1, ICON.phone, '주소창의 <b>설치 아이콘</b>(⬇)이 보이면 누르세요') +
        step(2, ICON.menu, '안 보이면 아래 <b>≡ 메뉴</b> → <b>현재 페이지 추가</b> → <b>홈 화면</b>') +
        step(3, ICON.app, '홈 화면의 <b>랜덤 로얄</b> 아이콘으로 여세요');
      extra = '<button class="go" type="button" data-act="chrome">크롬에서 열기 (더 쉬워요)</button>';
    } else if (isAndroid) {
      steps = step(1, ICON.dots, '오른쪽 위 <b>⋮ 메뉴</b>를 누르고') +
        step(2, ICON.phone, '<b>앱 설치</b>를 누르세요<br><small>(<b>홈 화면에 추가</b>만 있으면 누른 뒤 <b>설치</b>를 고르세요)</small>') +
        step(3, ICON.app, '홈 화면의 <b>랜덤 로얄</b> 아이콘으로 여세요');
      extra = '<p class="small">이미 설치했다면 홈 화면의 아이콘으로 열면 돼요.</p>';
    } else {
      steps = step(1, ICON.phone, '주소창 오른쪽의 <b>설치 아이콘</b>을 누르거나') +
        step(2, ICON.dots, '브라우저 메뉴 → <b>앱 설치</b> / <b>홈 화면에 추가</b>');
    }
    const box = document.createElement('div');
    box.id = 'rr-guide';
    box.innerHTML = `<div class="card"><div class="title">${title}</div><ol>${steps}</ol>${extra}
      <button class="ok" type="button" data-act="close">알겠어요</button></div>`;
    box.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]') && e.target.closest('[data-act]').dataset.act;
      if (act === 'close' || e.target === box) box.remove();
      else if (act === 'chrome') {
        const here = location.href.replace(/^https?:\/\//, '');
        location.href = 'intent://' + here + '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(location.href) + ';end';
      }
    });
    (document.body || document.documentElement).appendChild(box);
  }

  return I;
})();
