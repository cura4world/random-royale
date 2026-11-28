# 랜덤 로얄

폰 브라우저에서 세로로 하는 1대1 실시간 카드 대전 게임 (Phaser 3, 빌드 과정 없음).
지금은 1단계: 그림 대신 색깔 도형으로 기본 플레이가 완성된 상태입니다.

## 실행 방법 (로컬 서버)

이 폴더에서 PowerShell을 열고:

```powershell
python serve.py
```

그다음 브라우저에서 **http://localhost:8765** 를 엽니다. 끌 때는 PowerShell에서 `Ctrl+C`.

- `serve.py`는 `python -m http.server`와 같지만, 브라우저가 옛 파일을 기억하지 않게 해서 고친 뒤 새로고침만 하면 바로 반영됩니다.
- 다른 방법: `python -m http.server 8765` 또는 `npx serve -l 8765` (이 둘은 고친 뒤 `Ctrl+Shift+R`로 새로고침해야 할 수 있습니다).
- `index.html` 더블클릭으로도 열리긴 하지만, 2단계에서 그림을 넣으면 `file://` 주소에서는 그림 로딩이 막히니 서버로 여세요.

### PC에서 폰 화면처럼 보기

- 그냥 열어도 화면 가운데에 9:16 세로 화면으로 나옵니다.
- 실제 폰 크기로 보려면 크롬에서 `F12` → 왼쪽 위 휴대폰 아이콘(`Ctrl+Shift+M`) → 기기(예: iPhone 12 Pro) 선택 → 새로고침.

### 내 폰에서 해보기 (같은 와이파이)

`python serve.py`를 실행하면 `폰에서: http://192.168.x.x:8765` 주소가 나옵니다. 폰 브라우저에 그 주소를 입력하세요.
안 열리면 Windows 방화벽이 막은 것이니, 처음 실행할 때 뜨는 "Python 허용" 창에서 **개인 네트워크**를 허용하세요.

### 내 폰에 앱처럼 설치하기 (USB, 안드로이드)

폰을 USB로 연결하고(USB 디버깅 켜짐) 이 폴더에서 서버를 켠 다음:

```powershell
adb reverse tcp:8765 tcp:8765
```

폰 크롬에서 `http://localhost:8765` → 오른쪽 아래(또는 위) `⋮` → **설치 및 바로가기 만들기** → **설치**.
홈 화면의 "랜덤 로얄"은 전체 화면·세로 고정으로 열립니다. 단, **PC 서버가 켜져 있고 USB가 연결된 동안만** 실행됩니다
(케이블을 뺐다 꽂으면 `adb reverse`를 다시 실행). 아이콘을 바꾸려면 `assets/icon/app_icon.png`를 바꾸고 `python tools/make_icons.py`.

## 조작

1. 무작위 카드 6장 중 4장을 고르고 "전투 시작!"
2. 아래 카드를 끌어서 내 진영(강 아래쪽)에 놓으면 유닛이 나옵니다. 에너지는 1초에 1씩 차고 최대 10.
3. 같은 종류·같은 단계의 내 유닛 둘이 닿으면 합체합니다(최대 ★★★). 컴퓨터도 똑같이 합체합니다.
4. 상대 탑을 먼저 부수면 승리. 2분이 끝나면 탑 체력이 많은 쪽이 승리, 같으면 무승부.

## 테스트 도우미

주소 끝에 `?debug=1`을 붙이면 켜집니다 (예: `http://localhost:8765/?debug=1`).

- 키보드: `E` 에너지 가득, `T` 시간 30초 줄이기, `1`/`2`/`4` 배속
- 콘솔(F12): `RR.state()` 현재 상황, `RR.fillEnergy()`, `RR.skip(초)`, `RR.setSpeed(배속)`, `RR.spawn('giant', 'enemy', 360, 300)`, `RR.damageTower('enemy', 500)`

## 파일 구조

```
index.html            시작 파일 (Phaser는 CDN에서 불러옴)
serve.py              로컬 서버
css/style.css         화면 배치, 터치 스크롤·확대 막기
assets/images/        게임이 쓰는 그림 → assets/README.md 에 파일 이름 목록
assets/raw/           제미나이에서 받은 흰 배경 원본 (게임은 안 읽음)
tools/prepare_images.py  raw → images: 흰 배경 지우기, 여백 자르기, 가벼운 WebP로 저장
tools/make_icons.py   assets/icon/app_icon.png → icons/ (홈 화면·탭 아이콘)
manifest.json         홈 화면에 추가(PWA): 이름, 아이콘, 전체 화면, 세로 고정
js/config.js          판 시간, 에너지, 합체 배율, 탑 체력, AI 난이도 등 숫자 설정
js/units.js           유닛 데이터 (새 유닛은 여기에 추가)
js/art.js             이미지 키 관리. 그림이 없으면 도형으로 대체하고 콘솔에 경고
js/ui.js              카드·버튼 모양
js/entities/          Unit.js(유닛), Tower.js(탑)
js/ai.js              컴퓨터 AI
js/scenes/            Boot(불러오기) → Draft(카드 고르기) → Battle(전투) → Result(결과)
```

## 새 유닛 추가하기

`js/units.js`에 기존 유닛 한 덩어리를 복사해서 이름(키)과 숫자만 바꾸면 카드 고르기, 전투, 합체에 자동으로 들어갑니다.
그림이 없으면 `shape`(circle / triangle / square / diamond)와 `color`로 도형이 그려집니다.

## 무료로 웹에 올리기 (GitHub Pages)

1. https://github.com 에 가입하고 오른쪽 위 `+` → **New repository**. 이름은 예: `random-royale`, **Public** 선택 → Create.
2. 만든 저장소 화면에서 **uploading an existing file** 클릭 → 이 폴더 안의 파일과 폴더(`index.html`, `css`, `js`, `assets` …)를 끌어다 놓고 **Commit changes**.
   (`.claude` 폴더와 `serve.py`는 올리지 않아도 됩니다.)
3. 저장소의 **Settings** → 왼쪽 **Pages** → Source를 **Deploy from a branch**, Branch를 **main** / **(root)** 로 고르고 Save.
4. 1~2분 뒤 같은 화면 위쪽에 주소가 나옵니다: `https://<아이디>.github.io/random-royale/`
   이 링크를 폰에서 열면 바로 플레이할 수 있습니다.

파일을 고친 뒤에는 2번처럼 다시 올리면 몇 분 안에 링크에 반영됩니다.
