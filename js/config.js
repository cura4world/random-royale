// 게임 전체 설정값. 숫자만 바꿔서 게임 느낌을 조절할 수 있다.
const CONFIG = {
  // 게임 내부 해상도 (9:16 세로). 실제 화면 크기에 맞춰 자동으로 늘어나고 줄어든다.
  WIDTH: 720,
  HEIGHT: 1280,

  MATCH_SECONDS: 120,        // 한 판 시간 (2분)

  ENERGY_MAX: 10,
  ENERGY_START: 5,
  ENERGY_PER_SECOND: 1,      // 약 1초에 1씩

  HAND_SIZE: 4,              // 카드 칸 수
  LOCKED_SLOTS: 2,           // 잠긴 카드 칸 (아들이 채울 자리)

  MERGE: {
    MAX_TIER: 3,             // 합체 최대 단계
    SCALE: 1.3,              // 한 단계마다 크기 배율
    POWER: 1.8,              // 한 단계마다 체력·공격력 배율
  },

  TOWER: {
    HP: 2500,
    DAMAGE: 50,
    ATTACK_INTERVAL: 0.9,
    RANGE: 270,              // 탑 중심에서 유닛 가장자리까지
    RADIUS: 56,              // 판정용 크기 (유닛이 파고들지 않는 범위). 그림 크기는 art.js 배치표
    PROJECTILE_SPEED: 560,
  },

  // 화면 배치
  LAYOUT: {
    TOP_BAR: 70,
    ARENA_TOP: 70,
    ARENA_BOTTOM: 985,
    RIVER_Y: 528,
    RIVER_HALF: 20,
    ENEMY_TOWER: { x: 360, y: 190 },
    PLAYER_TOWER: { x: 360, y: 865 },
    // 유닛을 놓을 수 있는 구역
    PLAYER_ZONE: { x: 24, y: 556, w: 672, h: 414 },
    ENEMY_ZONE: { x: 24, y: 86, w: 672, h: 414 },
  },

  // 컴퓨터 난이도. 시작 화면에서 고른다. 숫자를 바꾸면 컴퓨터가 세지거나 약해진다.
  //   MIN_GAP        카드 사이 최소 간격 (초). 줄이면 더 자주 낸다
  //   EXTRA_GAP      여기에 0~이 값만큼 무작위로 더 기다림
  //   REACT_CHANCE   다가오는 내 유닛에 맞대응할 확률
  //   COUNTER_CHANCE 맞대응할 때 상성이 좋은 카드(units.js 의 goodVs)를 고를 확률
  //   MERGE_CHANCE   자기 유닛 위에 같은 카드를 겹쳐 일부러 합체시킬 확률
  //   PUSH           거인을 낸 뒤 원거리 유닛을 뒤에 붙여 함께 밀기
  //   SMART_DRAFT    카드 고르기에서 역할(하늘 공격, 탑 공격 등)을 생각해서 고르기
  AI: {
    THINK_INTERVAL: 0.6,     // 몇 초마다 생각할지
    DEFAULT_LEVEL: 'easy',
    LEVELS: {
      easy: {
        label: '쉬움', MIN_GAP: 4.0, EXTRA_GAP: 3.0, REACT_CHANCE: 0.35,
        COUNTER_CHANCE: 0.25, MERGE_CHANCE: 0, PUSH: false, SMART_DRAFT: false,
      },
      normal: {
        label: '보통', MIN_GAP: 2.2, EXTRA_GAP: 1.6, REACT_CHANCE: 0.7,
        COUNTER_CHANCE: 0.85, MERGE_CHANCE: 0.35, PUSH: true, SMART_DRAFT: true,
      },
      // 어려움(hard)은 아들이 숫자를 정해서 여기에 추가하면 시작 화면에 자동으로 나온다
    },
  },

  DRAFT_ROUNDS: 4,           // 카드 고르기 라운드 수 (= 덱 카드 수)
  DRAFT_CHOICES: 3,          // 라운드마다 보여 줄 카드 수
  DECK_MAX_COPIES: 2,        // 같은 카드는 덱에 최대 몇 장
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
    DRAFT_SECONDS: 15,       // 카드 고르기 한 라운드 제한 시간 (지나면 자동으로 고름)
    READY_SECONDS: 20,       // 덱 공개 뒤 자동으로 "준비 완료"가 되는 시간
  },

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
