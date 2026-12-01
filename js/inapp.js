// 카카오톡 같은 앱 안의 브라우저(인앱 브라우저)에서 열렸을 때 "크롬(사파리)으로 열기" 안내를 띄운다.
// 인앱 브라우저에서는 "홈 화면에 설치" 메뉴가 없어서, 진짜 브라우저로 옮겨 가야 앱처럼 설치할 수 있다.
//
//   안드로이드: 크롬으로 바로 넘어간다 (안 넘어가면 버튼을 누르면 됨)
//   아이폰:     사파리로 여는 방법을 보여 준다 (카카오톡은 버튼으로 사파리 열기도 시도)
//
// 테스트: 주소 끝에 ?inapp=android 또는 ?inapp=ios 를 붙이면 PC 에서도 안내 화면이 보인다 (넘어가지는 않음).
(() => {
  const ua = navigator.userAgent || '';
  const test = new URLSearchParams(location.search).get('inapp');
  const isKakao = /KAKAOTALK/i.test(ua);
  // 카카오톡 외에 흔한 인앱 브라우저: 네이버, 라인, 인스타그램, 페이스북, 밴드
  const isOtherInApp = /NAVER\(inapp|Line\/|Instagram|FBAN|FBAV|BAND\//i.test(ua);
  if (!test && !isKakao && !isOtherInApp) return;

  const isIOS = test ? test === 'ios' : /iPhone|iPad|iPod/i.test(ua);
  const here0 = location.href.replace(/[?&]inapp=[^&]*/, '').replace(/\?$/, '');
  // 넘어간 브라우저에서 "앱 설치" 버튼을 바로 보여 주려고 표시를 붙인다 (js/install.js 가 읽고 주소에서 지움)
  const here = here0 + (here0.includes('?') ? '&' : '?') + 'from=inapp';

  // 안드로이드: intent 주소로 크롬 앱을 지정해서 연다. 크롬이 없으면 같은 주소를 기본 브라우저로.
  const chromeIntent = 'intent://' + here.replace(/^https?:\/\//, '') +
    '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(here) + ';end';
  // 카카오톡 전용: 바깥 기본 브라우저(아이폰은 사파리)로 열기
  const kakaoExternal = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(here);

  function openOutside() {
    if (test) return; // 테스트 모드에서는 실제로 넘어가지 않음
    location.href = isIOS ? kakaoExternal : chromeIntent;
  }

  function show() {
    const box = document.createElement('div');
    box.id = 'inapp-guide';
    box.innerHTML = isIOS
      ? `<div class="card">
           <div class="title">Safari로 열어 주세요</div>
           <p>카카오톡 안에서는 홈 화면에 설치할 수 없어요.</p>
           ${isKakao || test ? '<button class="go" type="button">Safari로 열기</button>' : ''}
           <ol>
             <li>오른쪽 아래 <b>공유 버튼</b>(또는 <b>⋯</b>)을 누르고</li>
             <li><b>Safari로 열기</b>(다른 브라우저로 열기)를 누르세요.</li>
             <li>Safari에서 <b>공유 버튼 → 홈 화면에 추가</b>를 누르면 앱처럼 설치돼요.</li>
           </ol>
           <button class="stay" type="button">그냥 여기서 하기</button>
         </div>`
      : `<div class="card">
           <div class="title">크롬으로 열어 주세요</div>
           <p>카카오톡 안에서는 홈 화면에 설치할 수 없어요.<br>크롬에서 열면 앱처럼 설치할 수 있어요.</p>
           <button class="go" type="button">크롬으로 열기</button>
           <p class="small">안 넘어가면: 오른쪽 위 <b>⋮</b> → <b>다른 브라우저로 열기</b></p>
           <button class="stay" type="button">그냥 여기서 하기</button>
         </div>`;
    document.body.appendChild(box);
    const go = box.querySelector('.go');
    if (go) go.addEventListener('click', openOutside);
    box.querySelector('.stay').addEventListener('click', () => box.remove());
  }

  if (document.body) show();
  else document.addEventListener('DOMContentLoaded', show);

  // 안드로이드는 열자마자 한 번 크롬으로 넘어가 본다 (막히면 안내 화면의 버튼으로)
  if (!isIOS) setTimeout(openOutside, 300);
})();
