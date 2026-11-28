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
  DRAFT_OFFER: 6,            // 판 시작 때 보여주는 카드 수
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

  AI: {
    THINK_INTERVAL: 0.6,     // 몇 초마다 생각할지
    MIN_GAP: 4.0,            // 카드 사이 최소 간격 (초). 줄이면 컴퓨터가 더 세진다
    EXTRA_GAP: 3.0,          // 여기에 0~이 값만큼 무작위로 더 기다림
    REACT_CHANCE: 0.35,      // 내 유닛에 대응해서 낼 확률
  },

  COLORS: {
    player: 0x3b82f6,
    enemy: 0xef4444,
    energy: 0xc04cf5,
  },

  FONT: '"Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif',
};

// 주소 끝에 ?debug=1 을 붙이면 테스트 도우미가 켜진다.
CONFIG.DEBUG = new URLSearchParams(location.search).get('debug') === '1';
