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
//   shield   숫자  방패 체력: 피해를 먼저 받고, 깨지면 그다음부터 체력이 깎인다 (방패병)
//   heal     {amount, every, radius}  every 초마다 radius 안의 아군(자기 제외)을 amount 회복 (치유사)
//   slow     {pct, sec}  맞은 적의 이동·공격이 sec 초 동안 pct 만큼 느려진다 (서리 마법사)
//   charge   {after, speed, mult}  after 초 동안 쉬지 않고 걸으면 돌격(speed), 돌격 중 첫 타격은 mult 배 (망치 돌격병)
//   deathSpawn {key, count}  쓰러지면 key 유닛 count 마리가 나온다 (바위 거북 → 아기 거북)
//   token    true  카드가 아닌 딸림 유닛: 드래프트·카드 탭에 나오지 않는다
//
// 주문 카드 (RR-14): spell 칸이 있으면 유닛을 부르지 않고, 전장 어디든(강 건너 상대 진영 포함) 놓은 자리에 효과가 난다.
//   spell.kind    'arrows' 화살비 · 'meteor' 불덩이 · 'whirl' 회오리
//   spell.radius  범위 반지름 (원 가운데 ~ 유닛 가장자리)
//   spell.damage  피해 (화살비는 hits 번에 나눈 합). 카드 레벨이 붙으면 레벨마다 +8% (혼자 하기만)
//   spell.hits · time   화살비: time 초 동안 hits 번에 나눠 맞는다
//   spell.delay · push  불덩이: delay 초 뒤 땅에 닿아 피해, 맞은 땅 유닛을 push 만큼 밀쳐 낸다 (큰 유닛은 덜)
//   spell.pull · stun · pullSpeed  회오리: pull 초 동안 땅의 적을 가운데로 끌고(큰 유닛은 덜), 끝나고 stun 초 더 멈춤
//                  끌기가 끝나는 순간 damage(아주 약하게)를 한 번. 탑에는 영향 없음
//   spell.air     하늘 유닛도 맞는다     spell.towerPct  탑에는 피해의 이 비율만 (0 = 탑에 영향 없음)
//   주문은 합체하지 않는다.
//
// ※ 새 유닛은 늘 맨 뒤에 붙인다 (친구 대결이 이 순서의 번호로 유닛 종류를 주고받는다)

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
    hp: 1000,
    damage: 110,
    attackInterval: 1.5,
    range: 16,
    speed: 52,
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
    damage: 51,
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
    goodVs: ['scout', 'archer', 'swordsman', 'healer'],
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
    goodVs: ['giant', 'archer', 'mage', 'shield', 'charger'],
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

  // ---------------- 아레나 2 (트로피 250 · 350 · 450) ----------------
  shield: {
    name: '방패병',
    cost: 4,
    hp: 420,
    shield: 300,                   // 방패가 먼저 피해를 받는다 (깨지면 반짝)
    damage: 45,
    attackInterval: 1.1,
    range: 14,
    speed: 60,
    radius: 23,
    targets: 'any',
    projectile: null,
    art: 'unit_shield',
    shape: 'square',
    color: 0x2bb5a0,
    desc: '방패 300이 먼저 막음\n궁수·마법사에 강함',
    goodVs: ['archer', 'mage'],
  },

  healer: {
    name: '치유사',
    cost: 3,
    hp: 200,
    damage: 22,
    attackInterval: 1.2,
    range: 110,
    speed: 75,
    radius: 20,
    hitsAir: false,                // 빛 구슬은 땅의 적만
    heal: { amount: 30, every: 1.5, radius: 120 }, // 1.5초마다 둘레 아군(자기 제외) 30 회복
    targets: 'any',
    projectile: 'proj_heal',
    projectileSpeed: 480,
    art: 'unit_healer',
    shape: 'circle',
    color: 0x7ed957,
    desc: '둘레 아군을 회복\n하늘은 못 때림',
    goodVs: [],
  },

  kite: {
    name: '연 궁수',
    cost: 3,
    hp: 150,
    damage: 30,
    attackInterval: 1.1,
    range: 170,
    speed: 95,
    radius: 20,
    flying: true,
    hitsAir: true,
    targets: 'any',
    projectile: 'proj_arrow',
    projectileSpeed: 600,
    art: 'unit_kite',
    shape: 'wings',
    color: 0x8fd3ff,
    desc: '하늘을 나는 궁수\n근접 공격엔 안 맞음',
    goodVs: ['griffon', 'giant', 'swordsman'],
  },

  // ---------------- 아레나 3 (트로피 600 · 700 · 800) ----------------
  frost: {
    name: '서리 마법사',
    cost: 4,
    hp: 210,
    damage: 38,
    attackInterval: 1.4,
    range: 160,
    speed: 75,
    radius: 21,
    hitsAir: true,
    slow: { pct: 0.35, sec: 2 },   // 맞은 적의 이동·공격이 2초 동안 35% 느려짐
    targets: 'any',
    projectile: 'proj_frost',
    projectileSpeed: 520,
    art: 'unit_frost',
    shape: 'diamond',
    color: 0x9ad8ff,
    desc: '맞은 적이 느려짐\n하늘도 공격',
    goodVs: ['giant', 'griffon', 'charger'],
  },

  charger: {
    name: '망치 돌격병',
    cost: 4,
    hp: 500,
    damage: 75,
    attackInterval: 1.3,
    range: 16,
    speed: 70,
    radius: 23,
    charge: { after: 1.5, speed: 150, mult: 2 }, // 1.5초 쉬지 않고 걸으면 돌격, 첫 타격 2배
    targets: 'any',
    projectile: null,
    art: 'unit_charger',
    shape: 'triangle',
    color: 0xe0524d,
    desc: '달리면 돌격!\n첫 한 방 2배',
    goodVs: ['archer', 'mage', 'healer'],
  },

  turtle: {
    name: '바위 거북',
    cost: 6,
    hp: 880,
    damage: 50,
    attackInterval: 1.6,
    range: 18,
    speed: 40,
    radius: 34,
    splash: 45,                    // 근접 범위 공격 (맞은 자리 둘레 땅의 적 모두)
    deathSpawn: { key: 'turtle_baby', count: 2 },
    targets: 'any',
    projectile: null,
    art: 'unit_turtle',
    shape: 'square',
    color: 0x8a9a7b,
    desc: '큰 탱커 · 범위 공격\n쓰러지면 아기 거북 2',
    goodVs: ['swordsman', 'scout', 'shield'],
  },

  // 딸림 유닛 (카드 아님): 바위 거북이 쓰러지면 나온다
  turtle_baby: {
    name: '아기 거북',
    cost: 0,
    hp: 180,
    damage: 26,
    attackInterval: 1.0,
    range: 12,
    speed: 70,
    radius: 16,
    noMerge: true,
    token: true,
    targets: 'any',
    projectile: null,
    art: 'unit_turtle_baby',
    shape: 'circle',
    color: 0xa3b48f,
    desc: '바위 거북이 남긴 아기',
    goodVs: [],
  },

  // ---------------- 주문 카드 (RR-14) ----------------
  arrows: {
    name: '깃털 화살비',
    cost: 3,
    spell: { kind: 'arrows', radius: 120, damage: 135, hits: 3, time: 0.6, air: true, towerPct: 0.35 },
    art: 'spell_arrows_card',
    fx: 'spell_arrows_fx',
    shape: 'diamond',
    color: 0x9fd3ff,
    desc: '넓은 범위에 화살비\n땅·하늘 모두 약한 피해',
    goodVs: ['scout', 'archer', 'healer', 'mage', 'kite', 'frost'],
  },

  meteor: {
    name: '유성 불덩이',
    cost: 4,
    spell: { kind: 'meteor', radius: 62, damage: 270, delay: 0.55, push: 25, air: true, towerPct: 0.35 },
    art: 'spell_meteor_card',
    fx: 'spell_meteor_fx',
    shape: 'circle',
    color: 0xff7b29,
    desc: '좁은 범위에 큰 피해\n맞은 적을 살짝 밀쳐 내요',
    goodVs: ['mage', 'archer', 'healer', 'frost', 'charger', 'shield'],
  },

  whirl: {
    name: '회오리 바람',
    cost: 3,
    spell: { kind: 'whirl', radius: 110, damage: 60, pull: 1.2, stun: 1.8, pullSpeed: 170, air: false, towerPct: 0 },
    art: 'spell_whirl_card',
    fx: 'spell_whirl_fx',
    shape: 'diamond',
    color: 0x5fd3e6,
    desc: '땅의 적을 가운데로 모아\n잠깐 멈추게 해요 (큰 유닛은 덜)',
    goodVs: ['giant', 'charger', 'swordsman', 'turtle'],
  },
};

// 주문 카드인가 (RR-14)
function isSpell(key) {
  const d = UNITS[key];
  return !!(d && d.spell);
}

// 주문 피해: 기본 × 카드 레벨 배율 (1 + 0.08 × (레벨 − 1)). 친구 대결·자동 대전은 레벨 1
function spellDamage(def, level = 1) {
  return def.spell.damage * (1 + CONFIG.LEVEL_STEP * ((level || 1) - 1));
}

// 카드 설명 한 줄: 주문은 범위·피해, 유닛은 체력·공격 (카드 고르기·카드 탭)
function cardStatsLine(def, level = 1) {
  if (def.spell) {
    const S = def.spell;
    const dmg = Math.round(spellDamage(def, level));
    if (S.kind === 'whirl') return `범위 ${S.radius} · 끌기 ${S.pull}초+멈춤 ${S.stun}초 · 피해 ${dmg}`;
    return `범위 ${S.radius} · 피해 ${dmg} (탑 ${Math.round(dmg * S.towerPct)})`;
  }
  const m = 1 + CONFIG.LEVEL_STEP * ((level || 1) - 1);
  return `체력 ${Math.round(def.hp * m)}   공격 ${Math.round(def.damage * m)}`;
}
