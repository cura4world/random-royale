# 랜덤 로얄

폰 브라우저에서 세로로 하는 1대1 실시간 카드 대전 게임 (Phaser 3, 빌드 과정 없음).
유닛 6종(검사, 궁수, 거인, 화염 마법사, 정찰대, 그리폰 기수), 4라운드 카드 고르기, 컴퓨터 난이도 쉬움·보통.
새 유닛 3종은 그림이 들어오기 전까지 도형으로 나옵니다.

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

### 개발 중에 USB로 내 폰에서 해보기 (안드로이드)

설치용이 아니라 고친 내용을 바로 확인하는 용도입니다. 실제 설치는 아래 "웹에 올린 주소"에서 하세요
(localhost 주소로 설치하면 앱 꾸러미가 만들어지지 않아 반쪽 설치가 될 수 있습니다).

폰을 USB로 연결하고(USB 디버깅 켜짐) 이 폴더에서 서버를 켠 다음:

```powershell
adb reverse tcp:8765 tcp:8765
```

폰 크롬에서 `http://localhost:8765` 를 엽니다. PC 서버가 켜져 있고 USB가 연결된 동안만 열립니다
(케이블을 뺐다 꽂으면 `adb reverse`를 다시 실행).

아이콘을 바꾸려면 `assets/icon/app_icon.png`를 바꾸고 `python tools/make_icons.py`.

## 조작

1. 시작 화면에서 난이도(쉬움·보통)를 고르고 "게임 시작". 처음 열면 사용법 4장이 한 번 나옵니다.
2. 카드 고르기: 4라운드 동안 라운드마다 무작위 3장 중 1장을 골라 덱 4장을 만듭니다(같은 카드는 2장까지).
   컴퓨터도 같은 규칙으로 덱을 만들고, 다 고르면 서로의 덱을 보여 줍니다. 전투 중에도 위쪽에 상대 덱이 보입니다.
3. 아래 카드를 끌어서 내 진영(강 아래쪽)에 놓으면 유닛이 나옵니다. 에너지는 1초에 1씩 차고 최대 10.
4. 같은 종류·같은 단계의 내 유닛 둘이 닿으면 합체합니다(최대 ★★★, 정찰대는 합체 안 함). 컴퓨터도 똑같이 합체합니다.
5. 상대 탑을 먼저 부수면 승리. 2분이 끝나면 탑 체력이 많은 쪽이 승리, 같으면 무승부.

### 유닛 상성

| 유닛 | 에너지 | 특징 | 유리한 상대 |
|---|---|---|---|
| 검사 | 3 | 근접, 보통 | 화염 마법사, 궁수 |
| 궁수 | 3 | 원거리, 하늘도 공격 | 그리폰, 검사 |
| 거인 | 5 | 느리고 튼튼, 탑만 공격 | (탑 부수기 담당) |
| 화염 마법사 | 4 | 원거리 범위 공격, 하늘도 공격 | 정찰대, 뭉친 적 |
| 정찰대 | 2 | 빠른 3마리, 합체 안 함 | 거인, 궁수 |
| 그리폰 기수 | 4 | **하늘을 남**: 궁수·마법사·탑만 때릴 수 있음 | 검사, 정찰대, 거인 |

숫자는 모두 `js/units.js`, 난이도는 `js/config.js`의 `AI.LEVELS`에 있습니다.

## 테스트 도우미

주소 끝에 `?debug=1`을 붙이면 켜집니다 (예: `http://localhost:8765/?debug=1`).

- 키보드: `E` 에너지 가득, `T` 시간 30초 줄이기, `1`/`2`/`4` 배속
- 콘솔(F12): `RR.state()` 현재 상황, `RR.fillEnergy()`, `RR.skip(초)`, `RR.setSpeed(배속)`, `RR.spawn('giant', 'enemy', 360, 300)`, `RR.damageTower('enemy', 500)`
- `await RR.pickDraft([0, 0, 1, 2])`: 카드 고르기를 건너뛰고 전투 시작 (라운드마다 몇 번째 카드를 고를지)
- 테스트 모드에서는 사용법이 자동으로 뜨지 않습니다.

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
js/config.js          판 시간, 에너지, 합체 배율, 탑 체력, 난이도(AI.LEVELS), 카드 고르기 규칙 등 숫자 설정
js/units.js           유닛 데이터 (새 유닛은 여기에 추가. 비행·범위·여러 마리 같은 특수 규칙도 여기)
js/art.js             이미지 키 관리. 그림이 없으면 도형으로 대체 (SHAPE_ONLY 는 일부러 도형)
js/ui.js              카드·버튼 모양
js/entities/          Unit.js(유닛), Tower.js(탑)
js/ai.js              컴퓨터 AI (카드 고르기, 맞대응, 거인 밀기, 일부러 합체)
js/inapp.js           카카오톡 등 인앱 브라우저면 "크롬으로 열기" 안내
js/install.js         시작 화면의 "홈 화면에 설치" 버튼용
js/scenes/            Boot(불러오기) → Title(시작, HowTo 사용법) → Draft(카드 고르기) → Battle(전투) → Result(결과)
```

## 새 유닛 추가하기

`js/units.js`에 기존 유닛 한 덩어리를 복사해서 이름(키)과 숫자만 바꾸면 카드 고르기, 전투, 합체에 자동으로 들어갑니다.
그림이 없으면 `shape`(circle / triangle / square / diamond)와 `color`로 도형이 그려집니다.

## 웹에 올린 주소 (GitHub Pages)

- 게임 주소: **https://cura4world.github.io/random-royale/**
- 저장소(공개): https://github.com/cura4world/random-royale
- 올라가지 않는 파일은 `.gitignore`에 있습니다: `assets/raw/`(원본 그림), `assets/icon/`(아이콘 원본), `기획서.md`, `.claude/`.

### 게임을 고친 뒤 다시 올리기

이 폴더에서 PowerShell로 (그림을 바꿨다면 먼저 `python tools/prepare_images.py`):

```powershell
git add -A; git commit -m "고친 내용 한 줄 설명"; git push
```

1~2분 뒤 주소에 반영됩니다. GitHub가 파일을 약 10분 동안 기억(캐시)하므로, 폰에 설치한 앱에서 바로 안 바뀌면
10분쯤 뒤에 앱을 완전히 닫았다 다시 여세요. 반영 상황은 `gh run list` 또는 저장소의 **Actions** 탭에서 볼 수 있습니다.

### 폰에 앱처럼 설치하기

폰 크롬에서 위 게임 주소를 열고 `⋮` → **설치 및 바로가기 만들기** → **설치**.
아이폰은 Safari에서 열고 공유 버튼 → **홈 화면에 추가**.

카카오톡 등에서 링크를 눌러 앱 안의 브라우저로 열리면 설치 메뉴가 없어서, 게임이 "크롬(Safari)으로 열기" 안내를 띄웁니다
(`js/inapp.js`. 안드로이드는 크롬으로 바로 넘어감). PC에서 안내 화면을 보려면 주소 끝에 `?inapp=android` 또는 `?inapp=ios`.
