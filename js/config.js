// 게임 전체 설정값. 숫자만 바꿔서 게임 느낌을 조절할 수 있다.
const CONFIG = {
  // 게임 내부 해상도 (9:16 세로). 실제 화면 크기에 맞춰 자동으로 늘어나고 줄어든다.
  WIDTH: 720,
  HEIGHT: 1280,

  MATCH_SECONDS: 120,        // 한 판 시간 (2분)
  DOUBLE_ENERGY_AT: 30,      // 남은 시간이 이만큼이 되면 에너지가 2배로 찬다 (연장전도 2배)
  OVERTIME_SECONDS: 60,      // 시간이 끝났을 때 깬 탑 수가 같으면 연장전 (먼저 탑 하나를 깨면 승리, 그래도 없으면 무승부)

  ENERGY_MAX: 10,
  ENERGY_START: 5,
  ENERGY_PER_SECOND: 1,      // 약 1초에 1씩

  HAND_SIZE: 4,              // 손에 든 카드 수 (덱 8장 중 4장, 낸 카드는 덱 맨 뒤로 가고 "다음" 카드가 들어온다)
  DECK_SIZE: 8,              // 덱 카드 수

  MERGE: {
    MAX_TIER: 3,             // 합체 최대 단계
    SCALE: 1.3,              // 한 단계마다 크기 배율
    POWER: 1.8,              // 한 단계마다 체력·공격력 배율
  },

  // 탑: 한쪽에 본진 탑 1(가운데, 크게) + 날개 탑 2(양옆). 본진 탑을 깨면 바로 승리.
  //   본진 탑은 잠들어 있다가(공격 안 함) 본진 탑이 맞거나 날개 탑 하나가 깨지면 깨어난다.
  //   RANGE 는 탑 중심에서 유닛 가장자리까지, RADIUS 는 판정용 크기(유닛이 파고들지 않는 범위), SCALE 은 그림 배율
  TOWER: {
    PROJECTILE_SPEED: 560,
    main: { HP: 2400, DAMAGE: 60, ATTACK_INTERVAL: 1.0, RANGE: 230, RADIUS: 60, SCALE: 1.08 },
    wing: { HP: 1000, DAMAGE: 40, ATTACK_INTERVAL: 0.8, RANGE: 250, RADIUS: 48, SCALE: 0.82 },
  },

  // 전장 (게임 좌표 720 x 1040). 화면에는 폰에 맞게 배율로 그린다 (BattleScene.layoutView)
  LAYOUT: {
    ARENA_TOP: 0,
    ARENA_BOTTOM: 1040,
    RIVER_Y: 520,
    RIVER_HALF: 20,
    // 강은 다리 2개로만 건넌다 (하늘 유닛은 아무 데나). 다리 가운데 x 와 반폭
    BRIDGES: [165, 555],
    BRIDGE_HALF: 46,
    // 탑 자리: 0 = 본진, 1 = 왼쪽 날개, 2 = 오른쪽 날개 (화면에서 본 왼쪽·오른쪽)
    TOWERS: {
      enemy: [{ kind: 'main', x: 360, y: 118 }, { kind: 'wing', x: 165, y: 236 }, { kind: 'wing', x: 555, y: 236 }],
      player: [{ kind: 'main', x: 360, y: 922 }, { kind: 'wing', x: 165, y: 804 }, { kind: 'wing', x: 555, y: 804 }],
    },
    // 유닛을 놓을 수 있는 구역 (내 쪽 강 건너편까지만)
    PLAYER_ZONE: { x: 24, y: 556, w: 672, h: 464 },
    ENEMY_ZONE: { x: 24, y: 20, w: 672, h: 464 },
  },

  // 유닛 크기 배율 (전장이 커진 만큼): RADIUS 판정 크기, ART 보이는 그림 크기
  UNIT_SIZE: { RADIUS: 1.1, ART: 1.15 },

  // 컴퓨터 난이도. 시작 화면에서 고른다. 숫자를 바꾸면 컴퓨터가 세지거나 약해진다.
  //   MIN_GAP        카드 사이 최소 간격 (초). 줄이면 더 자주 낸다
  //   EXTRA_GAP      여기에 0~이 값만큼 무작위로 더 기다림
  //   REACT_CHANCE   다가오는 내 유닛에 맞대응할 확률
  //   COUNTER_CHANCE 맞대응할 때 상성이 좋은 카드(units.js 의 goodVs)를 고를 확률
  //   MERGE_CHANCE   자기 유닛 위에 같은 카드를 겹쳐 일부러 합체시킬 확률
  //   PUSH           거인을 낸 뒤 원거리 유닛을 뒤에 붙여 함께 밀기
  //   SMART_DRAFT    카드 고르기에서 역할(하늘 공격, 탑 공격 등)을 생각해서 고르기
  //   LANE_SMART     공격할 길(왼쪽·오른쪽 다리)을 상대 날개 탑 체력을 보고 고를 확률 (아니면 무작위 길)
  //   SPELL_SMART    주문 카드(RR-14)를 노려 쓸 확률(생각할 때마다). 낮으면 떼·뭉친 적을 덜 보고, 조준도 조금 빗나간다
  //   SPELL_VALUE    주문을 쓸 만하다고 보는 기준 (맞힐 적의 에너지 값 ÷ 주문 에너지). 낮을수록 아끼지 않고 쓴다
  //   SPELL_MISS     주문 조준이 빗나가는 최대 거리 (쉬움만)
  AI: {
    THINK_INTERVAL: 0.6,     // 몇 초마다 생각할지
    DEFAULT_LEVEL: 'easy',
    LEVELS: {
      easy: {
        label: '쉬움', MIN_GAP: 2.3, EXTRA_GAP: 1.8, REACT_CHANCE: 0.55,
        COUNTER_CHANCE: 0.45, MERGE_CHANCE: 0.1, PUSH: false, SMART_DRAFT: false, LANE_SMART: 0.5, SPELL_SMART: 0.45, SPELL_VALUE: 1.2, SPELL_MISS: 30,
      },
      normal: {
        label: '보통', MIN_GAP: 2.2, EXTRA_GAP: 1.6, REACT_CHANCE: 0.7,
        COUNTER_CHANCE: 0.85, MERGE_CHANCE: 0.35, PUSH: true, SMART_DRAFT: true, LANE_SMART: 0.8, SPELL_SMART: 0.8, SPELL_VALUE: 1.4, SPELL_MISS: 0,
      },
      // 어려움 (RR-12): 트로피 900부터 로비 "전투"의 컴퓨터, 연습에서도 고를 수 있다. 맞대응·상성·길 판단·에너지 운용을 보통보다 강하게
      hard: {
        label: '어려움', MIN_GAP: 1.7, EXTRA_GAP: 1.1, REACT_CHANCE: 0.85,
        COUNTER_CHANCE: 0.95, MERGE_CHANCE: 0.45, PUSH: true, SMART_DRAFT: true, LANE_SMART: 0.95, SPELL_SMART: 0.95, SPELL_VALUE: 1.3, SPELL_MISS: 0,
      },
    },
  },

  DRAFT_ROUNDS: 4,           // 카드 고르기 라운드 수
  DRAFT_CHOICES: 4,          // 라운드마다 보여 줄 카드 수
  DRAFT_PICKS: 2,            // 라운드마다 고르는 카드 수 (4라운드 × 2장 = 덱 8장)
  DECK_MAX_COPIES: 2,        // 같은 카드는 덱에 최대 몇 장 (연 카드가 적어 8장을 못 채우면 채울 수 있을 만큼 늘어남)
  RESULT_LOCK_MS: 800,       // 결과 화면이 뜬 뒤 버튼이 눌리지 않는 시간 (잘못 눌림 막기)

  // 친구 대결 (js/net.js 연결, js/duel.js 전투 맞추기)
  NET: {
    // 직접 연결용 STUN (내 공개 주소 알아내기, 무료)
    STUN_SERVERS: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.relay.metered.ca:80' }],
    // 중계(TURN): 직접 연결이 안 될 때만 Metered 에서 접속 정보를 받아 쓴다 (무료 월 500MB, 넘으면 그달 중계만 멈춤)
    TURN_API: {
      url: 'https://random-royale.metered.live/api/v1/turn/credentials',
      apiKey: '869cd9b0a08cc56c705b7063c49a54d7c675',
    },
    SNAPSHOT_HZ: 15,         // 방장 폰이 전투 상태를 보내는 횟수 (1초에)
    INTERP_MS: 120,          // 상대 폰이 부드럽게 그리려고 일부러 늦게 보여 주는 시간
    SNAPSHOT_HZ_RELAY: 10,   // 중계로 연결됐을 때는 덜 자주 보내서 중계 사용량을 줄인다 (한 판 약 0.2MB 덜 씀)
    INTERP_MS_RELAY: 170,    // 그만큼 조금 더 늦게 보여 주며 부드럽게
    DEPLOY_DELAY_MAX: 150,   // 방장 폰 카드 소환 지연의 최대값(ms). 상대 폰 카드가 늦게 도착하는 만큼 똑같이 늦춘다
    DRAFT_SECONDS: 20,       // 카드 고르기 한 라운드(2장) 제한 시간 (지나면 자동으로 고름)
    READY_SECONDS: 20,       // 덱 공개 뒤 자동으로 "준비 완료"가 되는 시간
  },

  // ---------------- 성장 (혼자 하기) — 저장은 js/progress.js ----------------
  // 아래 값은 친구 대결 버전 확인(net.js versionKey)에 들어가지 않는다. 화면과 저장에만 쓴다.
  // 카드 레벨 효과(능력치 +8%/레벨)와 업그레이드는 4단계에서 넣는다 (지금은 레벨 표시만).
  START_CARDS: ['swordsman', 'archer', 'giant'],  // 처음부터 연 카드 (레벨 1)
  // 혼자 하기 "전투" 한 판의 트로피·골드 (연습·친구 대결은 바뀌지 않음).
  //   패배 트로피는 아레나 1 에서만 LOSE_ARENA1. 트로피는 지금 아레나 문(ARENAS.from) 아래로 떨어지지 않는다.
  //   승리 골드와 하루 첫 승 골드는 승리 상자로 받는다 (상자를 열 때 들어옴)
  REWARDS: {
    win: { trophies: 30, gold: 50 },
    draw: { trophies: 5, gold: 25 },
    lose: { trophies: -15, gold: 15 },
    LOSE_ARENA1: -5,
    FIRST_WIN_GOLD: 100,
  },
  // 로비 "전투"의 컴퓨터 난이도 (아레나 번호 → CONFIG.AI.LEVELS 키). 'hard' 가 생기면 여기만 고친다
  ARENA_AI: { 1: 'easy', 2: 'normal', 3: 'normal' },
  HARD_FROM: 900,            // 트로피가 이만큼 되면 로비 "전투"의 컴퓨터가 어려움 (카드 레벨 4와 같은 때)
  LEVEL_MAX: 5,
  // 카드 레벨: 레벨마다 체력·공격 +8% (합체 배율과 곱함). 올리는 골드: 1→2, 2→3, 3→4, 4→5
  //   친구 대결은 모든 카드가 레벨 1. 컴퓨터 카드 레벨은 아레나 번호(트로피 900부터 4)
  LEVEL_STEP: 0.08,
  LEVEL_COST: [80, 160, 320, 640],
  AI_CARD_LEVEL_900: 4,
  // 카드 레벨 테두리 색: 1 쇠색, 2 초록, 3 파랑, 4 보라, 5 금색
  LEVEL_COLORS: [0x9aa3b5, 0x2fbf71, 0x3b82f6, 0x9b59d0, 0xffd23f],
  ARENAS: [
    { n: 1, name: '하늘섬 초원', from: 0 },
    { n: 2, name: '구름 항구', from: 250 },
    { n: 3, name: '폭풍 봉우리', from: 600 },
  ],
  // 카드가 열리는 트로피 (RR-02 설계). UNITS 에 아직 없는 카드는 이름만 (5단계에서 들어옴)
  //   UNITS 에 없는 카드는 트로피를 넘으면 저장에는 열린 것으로 적히지만("곧 열릴 카드") 드래프트에는 나오지 않는다.
  //   UNITS 에 들어오는 날부터 드래프트에 나온다.
  // ※ 순서를 바꾸거나 중간에 끼워 넣지 말 것 (진행 백업 코드가 이 순서로 카드 레벨을 적는다). 새 카드는 맨 뒤에.
  CARD_UNLOCKS: [
    { key: 'swordsman', at: 0 }, { key: 'archer', at: 0 }, { key: 'giant', at: 0 },
    { key: 'mage', at: 30 }, { key: 'scout', at: 90 }, { key: 'griffon', at: 160 },
    { key: 'shield', at: 250, name: '방패병' }, { key: 'healer', at: 350, name: '치유사' }, { key: 'kite', at: 450, name: '연 궁수' },
    { key: 'frost', at: 600, name: '서리 마법사' }, { key: 'charger', at: 700, name: '망치 돌격병' }, { key: 'turtle', at: 800, name: '바위 거북' },
    // RR-14 주문 카드 3장 (맨 뒤에 붙임)
    { key: 'arrows', at: 200, name: '깃털 화살비' }, { key: 'meteor', at: 500, name: '유성 불덩이' }, { key: 'whirl', at: 750, name: '회오리 바람' },
  ],
  // 트로피 길: 칸마다 받는 것. type gold(골드) · card(카드 열림) · arena(아레나 문) · title(칭호 + 골드).
  //   card · arena 칸은 트로피가 넘는 순간 카드가 열리며 저절로 "받음", gold · title 칸은 "받기"를 눌러 받는다.
  //   칸은 최고 트로피 기준 (트로피가 조금 내려가도 넘었던 칸은 받을 수 있다).
  // ※ 순서를 바꾸거나 중간에 끼워 넣지 말 것 (진행 백업 코드가 이 순서의 비트로 받은 칸을 적는다). 새 칸은 맨 뒤에.
  //   gold 칸의 card: 그 트로피에서 함께 열리는 카드 (보여 주기만. 실제로 여는 것은 CARD_UNLOCKS). 주문 카드 3장 (RR-14)
  ROAD: [
    { at: 30, type: 'card', key: 'mage' },
    { at: 50, type: 'gold', gold: 100 },
    { at: 90, type: 'card', key: 'scout' },
    { at: 100, type: 'gold', gold: 120 },
    { at: 150, type: 'gold', gold: 140 },
    { at: 160, type: 'card', key: 'griffon' },
    { at: 200, type: 'gold', gold: 160, card: 'arrows' },
    { at: 250, type: 'arena', arena: 2, key: 'shield' },
    { at: 300, type: 'gold', gold: 200 },
    { at: 350, type: 'card', key: 'healer' },
    { at: 400, type: 'gold', gold: 220 },
    { at: 450, type: 'card', key: 'kite' },
    { at: 500, type: 'gold', gold: 240, card: 'meteor' },
    { at: 550, type: 'gold', gold: 260 },
    { at: 600, type: 'arena', arena: 3, key: 'frost' },
    { at: 650, type: 'gold', gold: 300 },
    { at: 700, type: 'card', key: 'charger' },
    { at: 750, type: 'gold', gold: 320, card: 'whirl' },
    { at: 800, type: 'card', key: 'turtle' },
    { at: 850, type: 'gold', gold: 360 },
    { at: 900, type: 'gold', gold: 400 },
    { at: 950, type: 'gold', gold: 440 },
    { at: 1000, type: 'title', title: '전설 용병', gold: 1000 },
  ],

  COLORS: {
    player: 0x3b82f6,
    enemy: 0xef4444,
    energy: 0xc04cf5,
  },

  // 게임 글꼴: 주아체(Jua, OFL, assets/fonts/jua-game.woff2 = 쓰는 글자만 담음, tools/make_font.py 로 만듦).
  // 주아체에 없는 글자(닉네임 등)는 뒤의 폰 기본 글꼴로 나온다.
  FONT: '"Jua", "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif',
};

// 주소 끝에 ?debug=1 을 붙이면 테스트 도우미가 켜진다.
CONFIG.DEBUG = new URLSearchParams(location.search).get('debug') === '1';

// 폰에 기억하는 설정 (난이도, 사용법을 봤는지)
const SETTINGS = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem('rr.' + key);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) {
      return fallback;
    }
  },
  set(key, value) {
    try { localStorage.setItem('rr.' + key, JSON.stringify(value)); } catch (e) { /* 저장 못 해도 게임은 진행 */ }
  },
  level() {
    const k = SETTINGS.get('difficulty', CONFIG.AI.DEFAULT_LEVEL);
    return CONFIG.AI.LEVELS[k] ? k : CONFIG.AI.DEFAULT_LEVEL;
  },
};
