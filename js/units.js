// 유닛 데이터. 새 유닛을 만들려면 아래에 한 덩어리를 복사해서 값만 바꾸면 된다.
// 숫자는 컴퓨터끼리 500판 자동 대전으로 맞췄다 (기록은 밸런스-노트.md).
//
//   name           카드에 보이는 이름
//   cost           필요한 에너지
//   hp             체력
//   damage         한 번 공격할 때 데미지
//   attackInterval 공격 사이 시간 (초)
//   range          사거리 (유닛 가장자리끼리의 거리, 픽셀). 근접은 작게, 원거리는 크게
//   speed          이동 속도 (초당 픽셀)
//   radius         판정용 몸 크기 (반지름, 픽셀). 부딪힘·사거리·합체 판정에 쓴다.
//                  보이는 그림 크기는 따로이며 art.js 의 "그림 배치표"에서 radius 의 배수로 정한다.
//   targets        'any' = 가장 가까운 적 / 'tower' = 탑만 공격
//   projectile     원거리 공격일 때 날아가는 그림 키 (근접이면 null)
//   art            유닛 그림 키 → assets/images/<art>.png 를 넣으면 그 그림이 나온다
//   shape, color   그림이 없을 때 대신 그릴 도형과 색 ('circle' | 'triangle' | 'square' | 'diamond' | 'wings')
//   desc           카드 고르기 화면에 보이는 설명
//   goodVs         이 유닛이 유리한 상대 (컴퓨터가 맞대응할 때 참고). 밸런스를 바꾸면 같이 고친다.
//
// 특수 규칙 (필요한 유닛에만 쓴다)
//   flying   true  하늘을 난다: 땅 유닛과 부딪히지 않고, hitsAir 유닛과 탑만 이 유닛을 때릴 수 있다
//   hitsAir  true  하늘 유닛도 때린다 (원거리 유닛은 따로 안 써도 true 로 본다, 근접은 false)
//   splash   숫자  맞은 자리 둘레 이 반지름(픽셀) 안의 적 모두에게 피해 (범위 공격)
//   count    숫자  카드 한 장에 이만큼 한꺼번에 나온다
//   noMerge  true  합체하지 않는다 (여러 마리가 붙어서 나오는 유닛이 나오자마자 합체하지 않게)

const UNITS = {
  swordsman: {
    name: '검사',
    cost: 3,
    hp: 400,
    damage: 68,
    attackInterval: 1.0,
    range: 14,
    speed: 85,
    radius: 22,
    targets: 'any',
    projectile: null,
    art: 'unit_swordsman',
    shape: 'circle',
    color: 0xf5c542,
    desc: '근접 공격\n보통 속도',
    goodVs: ['mage', 'archer'],
  },

  archer: {
    name: '궁수',
    cost: 3,
    hp: 130,
    damage: 35,
    attackInterval: 1.1,
    range: 200,
    speed: 80,
    radius: 20,
    targets: 'any',
    projectile: 'proj_arrow',
    projectileSpeed: 640,
    art: 'unit_archer',
    shape: 'triangle',
    color: 0x5fd068,
    desc: '원거리 공격\n하늘도 공격',
    goodVs: ['griffon', 'swordsman'],
  },

  giant: {
    name: '거인',
    cost: 5,
    hp: 950,
    damage: 95,
    attackInterval: 1.5,
    range: 16,
    speed: 46,
    radius: 32,
    targets: 'tower',
    projectile: null,
    art: 'unit_giant',
    shape: 'square',
    color: 0xb07a4f,
    desc: '느리고 튼튼함\n탑만 공격',
    goodVs: [],                    // 유닛과 싸우지 않고 탑을 부수는 역할
  },

  mage: {
    name: '화염 마법사',
    cost: 4,
    hp: 200,
    damage: 54,
    attackInterval: 1.7,
    range: 150,
    speed: 75,
    radius: 21,
    targets: 'any',
    projectile: 'proj_fireball',
    projectileSpeed: 420,
    splash: 50,                    // 불덩이가 떨어진 자리 반지름 50 안의 적 모두 피해
    art: 'unit_mage',
    shape: 'diamond',
    color: 0xff7a3d,
    desc: '범위 공격\n뭉친 적에 강함',
    goodVs: ['scout', 'archer', 'swordsman'],
  },

  scout: {
    name: '정찰대',
    cost: 2,
    hp: 105,                       // 한 마리 체력 (3마리 합 315)
    damage: 28,
    attackInterval: 0.7,
    range: 10,
    speed: 130,
    radius: 14,
    count: 3,                      // 카드 한 장에 3마리
    noMerge: true,                 // 붙어서 나오므로 서로 합체하지 않음 (3마리가 함께 나와 바로 합쳐지는 것을 막으려는 것)
    targets: 'any',
    projectile: null,
    art: 'unit_scout',
    shape: 'circle',
    color: 0x36c9b0,
    desc: '빠른 3마리\n거인에 강함',
    goodVs: ['giant', 'archer', 'mage'],
  },

  griffon: {
    name: '그리폰 기수',
    cost: 4,
    hp: 360,
    damage: 52,
    attackInterval: 1.1,
    range: 40,
    speed: 90,
    radius: 24,
    flying: true,                  // 원거리 유닛과 탑만 이 유닛을 때릴 수 있다
    hitsAir: true,
    targets: 'any',
    projectile: null,
    art: 'unit_griffon',
    shape: 'wings',
    color: 0x7fb8ff,
    desc: '하늘을 남\n근접 공격엔 안 맞음',
    goodVs: ['swordsman', 'scout', 'giant'],
  },
};
