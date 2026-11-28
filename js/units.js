// 유닛 데이터. 새 유닛을 만들려면 아래에 한 덩어리를 복사해서 값만 바꾸면 된다.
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
//   shape, color   그림이 없을 때 대신 그릴 도형과 색 ('circle' | 'triangle' | 'square' | 'diamond')
//   desc           카드 고르기 화면에 보이는 설명

const UNITS = {
  swordsman: {
    name: '검사',
    cost: 3,
    hp: 340,
    damage: 60,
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
  },

  archer: {
    name: '궁수',
    cost: 3,
    hp: 150,
    damage: 42,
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
    desc: '원거리 공격\n체력 낮음',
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
  },
};
