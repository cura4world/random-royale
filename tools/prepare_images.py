"""
제미나이에서 받은 흰 배경 그림을 게임에 넣을 투명한 가벼운 그림(WebP)으로 바꾼다.

    assets/raw/<이름>.png  →  assets/images/<이름>.webp

사용법 (random-royale 폴더에서):
    python tools/prepare_images.py                    raw 폴더의 그림 전부
    python tools/prepare_images.py unit_swordsman     이 그림만 (여러 개 써도 됨)

하는 일
    1. 그림 바깥 테두리에서 이어진 흰 배경만 투명하게 지운다.
       외곽선 안쪽의 흰색(눈 흰자, 하이라이트)은 바깥과 이어져 있지 않으므로 남는다.
       단, 사방이 막혔어도 크고 순수한 흰 영역(활과 활시위 사이 등)은 배경으로 보고 지운다.
       (KEEP_ENCLOSED_WHITE 목록의 그림은 이 단계를 건너뛴다.)
       배경과 맞닿은 가장자리는 부드럽게 처리해서 흰 테두리가 남지 않게 한다.
    2. 그림 둘레에 여백을 5%만 남기고 자른다.
    3. 가이드 표의 권장 크기보다 크면 그 크기로 줄인다 (비율 유지, 폰 로딩용).
    4. WebP 로 저장한다 (WEBP_QUALITY). 투명도는 그대로이고 PNG 보다 훨씬 가볍다.

예외
    - arena_bg       배경 지우기 없이, 게임의 배경 칸 비율에 맞게 자르기만 한다(찌그러짐 방지).
                     그림의 물길이 게임의 강 경계선 높이에 오도록 자르는 위치를 고른다.
                     ARENA_FEATURES 에 그림의 다리·받침 위치가 적힌 그림(RR-13 새 전장 그림)은
                     다리·날개 받침 → 게임 다리 x, 강 → 게임 강 y, 본진 받침 → 본진 탑 y 에 오도록
                     가로는 고르게, 세로는 강 위·아래를 따로 늘려 맞춘다(판정 좌표는 그대로, 그림을 맞춘다).
    - fx_spark, fx_ring  흰색 그림이라 "검은 배경"에서 만든다. 밝기를 투명도로 바꾼다.
    - 이미 투명한 PNG(ChatGPT 등)  배경 지우기는 건너뛰고 자르기만 한다.
    - 체크무늬가 그려진 그림(가짜 투명)  경고를 출력하고 저장하지 않는다.

필요한 것: pip install pillow numpy scipy
"""
import difflib
import re
import sys
from pathlib import Path

try:
    import numpy as np
    from PIL import Image
    from scipy import ndimage
except ImportError as e:
    print(f"필요한 파이썬 패키지가 없습니다: {e.name}")
    print("    pip install pillow numpy scipy")
    sys.exit(1)

ROOT = Path(__file__).resolve().parent.parent
# 게임용 그림은 WebP 로 저장한다: 투명도 그대로, PNG 보다 훨씬 가볍다 (폰 로딩용).
# 품질 0~100. 높을수록 원본에 가깝고 무겁다. js/art.js 의 IMAGE_EXT 와 확장자를 맞춘다.
OUT_EXT = ".webp"
WEBP_QUALITY = 90          # 캐릭터·탑·카드 등 (외곽선이 굵은 그림)
ARENA_WEBP_QUALITY = 85    # 배경 (화면 전체에 깔리고 위에 유닛이 올라가 차이가 덜 보인다)
RAW_DIR = ROOT / "assets" / "raw"
OUT_DIR = ROOT / "assets" / "images"
EXTS = (".png", ".jpg", ".jpeg", ".webp")

# 게임이 쓰는 그림 이름과 최대 크기(긴 변, px). 그림-제작-가이드.md 1번 표의 권장 크기.
MAX_SIDE = {
    "unit_swordsman": 512, "unit_archer": 512, "unit_giant": 512,
    "tower_player": 576, "tower_enemy": 576, "tower_rubble": 512,
    "arena_bg": None,
    "card_frame": 544, "card_locked": 544,
    "unit_base_player": 256, "unit_base_enemy": 256,
    "proj_arrow": 256, "proj_ball": 128,
    "fx_spark": 64, "fx_ring": 256,
    # 새 유닛 3종과 불덩이
    "unit_mage": 512, "unit_scout": 512, "unit_griffon": 512, "proj_fireball": 128,
    # RR-10 새 카드 6장 + 아기 거북 + 발사체 2개 + 아이콘 (그림-제작-가이드-새카드.md 20~31번)
    #   넣은 뒤 js/art.js 의 SHAPE_ONLY 에서 그 키를 지우면 도형 대신 그림이 나온다
    "unit_shield": 512, "unit_healer": 512, "unit_kite": 512, "unit_frost": 512,
    "unit_charger": 512, "unit_turtle": 512, "unit_turtle_baby": 512,
    "proj_heal": 128, "proj_frost": 256,
    "icon_trophy": 256, "icon_gold": 256,
    # 아레나 2·3 배경 (배경처럼 자르기만). 넣은 뒤 js/art.js 의 NOT_YET 에서 키를 지운다
    "arena_bg_2": None, "arena_bg_3": None,
    # RR-13 병사가 서는 탑: 본진/날개 × 내 편/상대 + 탑 위 병사 (js/entities/Tower.js)
    "tower_main_player": 640, "tower_main_enemy": 640, "tower_wing_player": 560, "tower_wing_enemy": 560,
    "tower_soldier": 256,
    # RR-14 주문 카드 3장: 카드 그림 + 전장 효과 그림 (화살 1개, 비스듬히 떨어지는 불덩이, 위에서 본 소용돌이)
    "spell_arrows_card": 512, "spell_meteor_card": 512, "spell_whirl_card": 512,
    "spell_arrows_fx": 256, "spell_meteor_fx": 384, "spell_whirl_fx": 512,
}
# 배경(arena_bg)은 배경 지우기 없이, 게임의 배경 칸 비율에 맞게 잘라서 저장한다.
# 게임은 배경을 칸 크기로 늘려 그리므로, 비율이 다르면 찌그러진다.
# 자를 때 그림의 물길(가운데 파란 띠)이 게임의 강 경계선 높이에 오도록 위아래 위치를 고른다.
# 칸 크기와 강 위치는 js/config.js 의 WIDTH, LAYOUT.ARENA_TOP / ARENA_BOTTOM / RIVER_Y 에서 읽는다.
ARENA_KEY = "arena_bg"
# 배경처럼 다루는 그림 (배경 지우기 없이 비율에 맞게 자르기)
ARENA_KEYS = {"arena_bg", "arena_bg_2", "arena_bg_3"}
# 물길 위치를 자동으로 못 찾거나 잘못 찾으면, 그림 세로 몇 %에 물길 가운데가 있는지 직접 적는다 (예: 0.49).
ARENA_RIVER_OVERRIDE = None
# 배경 확대 배율. 1.0 = 비율만 맞추고 최대한 넓게, 클수록 가운데만 남기고 양옆 절벽·구름을 더 잘라낸다.
# 1.12 = 섬 느낌(양옆 절벽, 구석 구름)을 남기면서 내 탑 받침이 풀밭 위에 오는 값. 1.17 = 절벽을 거의 다 잘라냄.
# 물길 위치 맞추기는 확대해도 그대로 된다.
ARENA_ZOOM = 1.12

# RR-13 새 전장 그림의 실제 자리 (그림 전체를 1로 본 비율). 제미나이가 자리표(다리 23%·77%)보다
# 다리·날개 받침을 안쪽(약 28~29%·71~72%)에, 본진 받침을 16~18%·78%에 그려서 직접 재서 적었다.
#   river  물길 가운데 높이          lanes  왼쪽·오른쪽 다리(= 날개 받침) 가운데 x
#   main   위·아래 본진 받침 윗면 가운데 높이
# 여기 있는 그림은 ARENA_ZOOM 대신 이 자리를 게임 좌표(config.js LAYOUT)에 맞춰 늘린다.
# 그림을 새로 받으면 다시 재서 고친다 (재는 법: 강은 파란 띠의 위·아래 끝 가운데,
# 다리는 강 줄에서 물이 끊긴 곳의 가운데, 받침은 받침 윗면 색이 이어진 곳의 가운데).
ARENA_FEATURES = {
    "arena_bg":   {"river": 0.497, "lanes": (0.2915, 0.709), "main": (0.165, 0.780)},
    "arena_bg_2": {"river": 0.500, "lanes": (0.2785, 0.721), "main": (0.181, 0.784)},
    "arena_bg_3": {"river": 0.500, "lanes": (0.278, 0.722), "main": (0.177, 0.786)},
}
ARENA_OUT = (720, 1040)   # 맞춘 배경의 크기 (게임 전장 720x1040 과 같은 비율, 1:1)
GLOW = {"fx_spark", "fx_ring"}      # 검은 배경 → 밝기를 투명도로

MARGIN = 0.05     # 남길 여백 (그림 긴 변의 5%)
BG_TOL = 24       # 배경색과 채널마다 이 값(0~255) 이내로 비슷하면 배경 후보
EDGE = 3          # 배경과 맞닿은 가장자리 몇 px을 부드럽게 처리할지

# 사방이 막힌 흰 영역(예: 활과 활시위 사이)도 아래 두 조건을 모두 만족하면 배경으로 보고 지운다.
#   크기: 그림 넓이의 0.15% 이상. 눈 흰자는 0.02% 안팎, 방패 하이라이트는 0.08% 정도라 남는다.
#   색:   배경과 거의 같은 순수한 흰색 (배경색과의 평균 차이가 5 이하).
#         실제 그림에서 활 안쪽 빈 곳은 1~2, 칼날 하이라이트는 약 10이었다.
#         칼날처럼 크지만 살짝 회색·푸른빛이 도는 하이라이트는 이 조건 때문에 남는다.
HOLE_MIN_AREA = 0.0015
HOLE_MAX_TINT = 5.0

# 위의 "막힌 흰 영역 지우기"를 끌 그림 목록. 여기 있는 그림은 바깥과 이어진 흰 배경만 지운다.
# 흰 문양(탑 깃발의 날개·불꽃)처럼 크고 하얀 부분이 그림의 일부인 경우에 넣는다.
KEEP_ENCLOSED_WHITE = ["tower_player", "tower_enemy"]

# 그림마다 다른 여백. 카드처럼 그림 테두리가 곧 카드 가장자리인 것은 여백 없이 바짝 자른다
# (여백이 있으면 게임이 카드 폭에 여백까지 넣어서 카드 몸통이 작아진다).
MARGIN_BY_KEY = {"card_frame": 0.0, "card_locked": 0.0}

# 오른쪽 아래 구석의 제미나이 워터마크가 그림 위에 겹쳐 그려진 경우, 좌우 대칭인 그림은
# 왼쪽 아래 구석을 거울처럼 비춰서 워터마크 자리만 덮는다. 대칭인 그림만 넣는다.
MIRROR_FIX_WATERMARK = ["card_frame", "card_locked"]

# 사방이 막힌 흰 영역을 지우지 않고 "반투명한 색"으로 바꿀 그림과 그 색 (RGB).
# 마법진의 띠와 가운데가 반투명한 팀 색 바닥이 된다. 띠 안의 룬 글자는 불투명하게 남는다.
TINT_ENCLOSED_WHITE = {
    "unit_base_player": (0x3B, 0x82, 0xF6),   # 파랑 #3b82f6 (config.js COLORS.player)
    "unit_base_enemy": (0xEF, 0x44, 0x44),    # 빨강 #ef4444 (config.js COLORS.enemy)
}
TINT_ALPHA = 0.35   # 반투명 바닥의 불투명도 (0 = 투명, 1 = 꽉 찬 색)

# 탑 전망대(기둥 사이)처럼 그림 "위쪽"에서 사방이 막힌 흰 영역은 어두운 안쪽 그늘색으로 채우고,
# 그보다 아래의 막힌 흰 영역(깃발의 흰 날개·불꽃 문양)은 그대로 남기는 그림.  키: (그늘색 RGB, 위쪽 기준 비율)
#   위쪽 기준 0.3 = 그림 높이의 위 30% 안에 가운데가 있는 흰 영역만 그늘로 채운다.
INTERIOR_ENCLOSED_WHITE = {
    "tower_main_player": ((0x3A, 0x3F, 0x58), 0.3), "tower_main_enemy": ((0x3A, 0x3F, 0x58), 0.3),
    "tower_wing_player": ((0x3A, 0x3F, 0x58), 0.3), "tower_wing_enemy": ((0x3A, 0x3F, 0x58), 0.3),
}

# 가장자리를 더 넓게 부드럽게 처리할 그림 (원본 픽셀 수). 흰 배경으로 옅어지는 빛 번짐이
# 불투명한 연한 테두리로 남지 않고, 반투명한 빛으로 바뀐다.
SOFT_EDGE_BY_KEY = {"proj_ball": 48, "proj_heal": 48, "proj_frost": 40}

# 위에서 본 소용돌이처럼 "가운데가 흰색"인 둥근 그림: 흰 배경을 지운 뒤, 그림 가운데 둘레의 흰 부분은
# 지우지 않고 밝은 반투명으로 되살린다. 키: (가운데부터 이 반지름 비율까지 꽉, 이 비율에서 0이 됨, 불투명도)
#   소용돌이 팔 사이 흰 틈은 바깥까지 이어져 있어서 "막힌 흰 영역 남기기"로는 가운데가 지워진다 (RR-14)
CENTER_WHITE_GLOW = {"spell_whirl_fx": (0.45, 0.75, 0.6)}

# 다른 카드보다 연하고 가늘어 보이는 그림 보강 (RR-15): 채도·대비를 올리고, 진한 외곽선을 굵게,
# 그림 뒤에 은은한 색 빛 원을 깐다. 키: {sat 채도 배율, con 대비 배율, line 외곽선을 굵게 할 px, glow 빛 색 RGB, glowA 빛 불투명도}
CARD_BOOST = {"spell_arrows_card": {"sat": 1.6, "con": 1.2, "line": 3, "glow": (70, 120, 235), "glowA": 0.75}}


def card_boost(rgba, spec, notes):
    out = rgba.copy()
    a = out[..., 3] / 255.0
    rgb = out[..., :3]
    # 채도: 회색(밝기)에서 멀어지게
    lum = (0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2])[..., None]
    rgb = lum + (rgb - lum) * spec["sat"]
    # 대비: 128 둘레로 벌리기
    rgb = (rgb - 128.0) * spec["con"] + 128.0
    rgb = np.clip(rgb, 0, 255)
    # 외곽선 굵게: 진한 선(보이는 곳의 어두운 색)을 line px 넓혀 남색으로 칠한다
    dark = (a > 0.5) & (rgb.max(axis=2) < 85)
    grow = ndimage.binary_dilation(dark, iterations=spec["line"]) & ~dark
    navy = np.array([29.0, 31.0, 51.0], np.float32)
    rgb[grow] = navy * 0.9 + rgb[grow] * 0.1
    a = np.where(grow, 1.0, a)
    # 뒤에 깔 빛 원 (그림 덩어리 가운데, 멀수록 옅게)
    h, w = a.shape
    ys, xs = np.nonzero(a > 0.5)
    cy, cx = (ys.min() + ys.max()) / 2, (xs.min() + xs.max()) / 2
    rad = max(ys.max() - ys.min(), xs.max() - xs.min()) / 2
    yy, xx = np.mgrid[0:h, 0:w]
    r = np.hypot(yy - cy, xx - cx) / max(rad, 1)
    ga = np.clip(1 - r / 1.1, 0, 1) ** 1.1 * spec["glowA"]  # 그림보다 조금 넓게 퍼지는 빛
    gc = np.array(spec["glow"], np.float32)
    na = a + ga * (1 - a)
    col = (rgb * a[..., None] + gc * (ga * (1 - a))[..., None]) / np.maximum(na[..., None], 1e-3)
    out[..., :3] = col
    out[..., 3] = na * 255.0
    notes.append(f"그림 보강: 채도 ×{spec['sat']}, 대비 ×{spec['con']}, 외곽선 +{spec['line']}px, 뒤에 빛 원 (불투명도 {spec['glowA']})")
    return out


def center_white_glow(rgba, src_rgb, spec, notes):
    """그림 덩어리의 가운데에서 멀수록 옅게, 지워진(투명해진) 흰 부분에 밝은 반투명 흰색을 깐다."""
    full, zero, op = spec
    a = rgba[..., 3] / 255.0
    vis = a > 0.5
    ys, xs = np.nonzero(vis)
    cy, cx = (ys.min() + ys.max()) / 2, (xs.min() + xs.max()) / 2
    rad = max(ys.max() - ys.min(), xs.max() - xs.min()) / 2
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    r = np.hypot(yy - cy, xx - cx) / max(rad, 1)
    w = np.clip((zero - r) / max(zero - full, 1e-3), 0, 1) * op       # 가운데 op → 바깥 0
    whiteness = np.clip((src_rgb.min(axis=2) - 200) / 55.0, 0, 1)        # 원래 흰색이었던 정도
    add = w * whiteness * (1 - a)
    new_a = a + add
    col = rgba[..., :3]
    white = np.array([255.0, 255.0, 255.0], np.float32)
    out = rgba.copy()
    out[..., :3] = np.where(new_a[..., None] > 1e-3, (col * a[..., None] + white * add[..., None]) / np.maximum(new_a[..., None], 1e-3), col)
    out[..., 3] = new_a * 255.0
    notes.append(f"가운데 흰 부분을 밝은 반투명(최대 {op:.0%})으로 되살렸습니다 (반지름 {full:.0%}까지 꽉, {zero:.0%}에서 0).")
    return out


class Skip(Exception):
    """이 그림은 저장하지 않고 건너뛴다 (이유를 메시지로)."""


def outer_band(h, w, width):
    m = np.zeros((h, w), bool)
    m[:width] = m[-width:] = True
    m[:, :width] = m[:, -width:] = True
    return m


def background_color(rgb):
    """그림 맨 바깥 2px 테두리의 중간값 색 = 배경색으로 본다."""
    h, w = rgb.shape[:2]
    return np.median(rgb[outer_band(h, w, 2)], axis=0)


def looks_like_checkerboard(rgb):
    """바깥쪽 띠에 흰색과 연회색이 규칙적으로 번갈아 나오면 그려진 체크무늬로 본다."""
    h, w = rgb.shape[:2]
    band = rgb[outer_band(h, w, max(4, int(min(h, w) * 0.08)))].astype(int)
    lo, hi = band.min(1), band.max(1)
    neutral = (hi - lo <= 20) & (lo >= 150)
    if neutral.mean() < 0.5:
        return False
    light = band.mean(1)
    white = neutral & (light >= 244)
    grey = neutral & (light >= 160) & (light <= 238)
    if white.mean() < 0.15 or grey.mean() < 0.15:
        return False
    # 위아래 가장자리 몇 줄에서 흰↔회색이 여러 번 바뀌는지
    hits = 0
    for f in (0.01, 0.03, 0.05, 0.95, 0.97, 0.99):
        line = rgb[min(h - 1, int(h * f))].astype(int)
        l = line.mean(1)
        n = line.max(1) - line.min(1) <= 20
        cls = np.where(n & (l >= 244), 1, np.where(n & (l >= 160) & (l <= 238), 0, -1))
        c = cls[cls >= 0]
        if c.size >= w * 0.5 and np.count_nonzero(np.diff(c)) >= 6:
            hits += 1
    return hits >= 3


def remove_white_background(rgba, notes, keep_enclosed=False, tint_color=None, edge=EDGE, interior=None):
    rgb = rgba[..., :3].astype(np.float32)
    h, w = rgb.shape[:2]
    bg = background_color(rgb)
    if bg.min() < 200:
        notes.append(f"! 배경이 흰색이 아닌 것 같습니다 (테두리 색 RGB {tuple(int(v) for v in bg)}). "
                     "이 색을 배경으로 보고 지웠으니 결과를 꼭 확인하세요.")

    # 배경색과 비슷한 픽셀 중, 그림 바깥 테두리와 이어진 덩어리만 배경이다.
    # (4방향 연결: 외곽선의 대각선 틈으로 새어 들어가지 않게)
    dist = np.abs(rgb - bg).max(axis=2)
    cand = dist <= BG_TOL
    labels, n = ndimage.label(cand)
    edge_ids = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    edge_ids = edge_ids[edge_ids > 0]

    # 바깥과 안 이어진(사방이 막힌) 흰 영역 중 크고 순수한 흰색인 것도 배경이다.
    ids = np.arange(1, n + 1)
    sizes = ndimage.sum(cand, labels, ids)
    tint = ndimage.mean(dist, labels, ids)
    big_enclosed = (sizes >= h * w * HOLE_MIN_AREA) & ~np.isin(ids, edge_ids)
    pure = big_enclosed & (tint <= HOLE_MAX_TINT)
    tint_ids = ids[:0]
    tint_alpha = TINT_ALPHA
    if interior is not None:
        # INTERIOR_ENCLOSED_WHITE: 위쪽의 막힌 흰 영역은 불투명한 그늘색, 나머지 막힌 흰 영역은 남긴다
        tint_color, top = interior
        tint_alpha = 1.0
        cy = np.array(ndimage.center_of_mass(cand, labels, ids))[:, 0] if n else np.zeros(0)
        # 전망대 기둥 사이 틈은 작은 조각이 여럿이라 크기 기준을 낮춘다 (넓이 0.02% 이상, 거의 흰색)
        small_enclosed = (sizes >= h * w * 0.0002) & ~np.isin(ids, edge_ids) & (tint <= 12)
        tint_ids = ids[small_enclosed & (cy < top * h)]
        big_enclosed = big_enclosed & ~np.isin(ids, tint_ids)
        hole_ids = ids[:0]
        notes.append(f"위쪽(높이 {top:.0%} 안) 막힌 흰 영역 {tint_ids.size}개를 그늘색으로 채우고, "
                     f"아래쪽 막힌 큰 흰 영역 {int(np.count_nonzero(big_enclosed))}개(문양)는 남겼습니다.")
    elif tint_color is not None:
        # TINT_ENCLOSED_WHITE 목록의 그림: 막힌 큰 흰 영역은 지우는 대신 반투명한 색 바닥으로 바꾼다
        tint_ids = ids[big_enclosed]
        hole_ids = ids[:0]
        notes.append(f"사방이 막힌 흰 영역 {tint_ids.size}개를 반투명한 색(불투명도 {TINT_ALPHA:.0%})으로 바꿨습니다.")
    elif keep_enclosed:
        # KEEP_ENCLOSED_WHITE 목록의 그림: 막힌 흰 영역은 하나도 지우지 않는다
        hole_ids = ids[:0]
        notes.append(f"KEEP_ENCLOSED_WHITE 목록이라 사방이 막힌 흰 영역은 지우지 않았습니다"
                     f" (원래라면 지웠을 영역 {int(np.count_nonzero(pure))}개).")
    else:
        hole_ids = ids[pure]
        kept = int(np.count_nonzero(big_enclosed & ~pure))
        if hole_ids.size:
            notes.append(f"사방이 막힌 흰 영역 {hole_ids.size}개를 배경으로 보고 지웠습니다 (예: 활과 활시위 사이).")
        if kept:
            notes.append(f"크지만 순수한 흰색이 아니라 그림으로 보고 남긴 흰 영역 {kept}개 (예: 칼날 하이라이트).")

    outer = np.isin(labels, np.concatenate([edge_ids, hole_ids]))   # 지울 배경
    tintmask = np.isin(labels, tint_ids)                             # 색 바닥으로 바꿀 흰 영역
    bgmask = outer | tintmask

    alpha = np.where(bgmask, 0.0, 1.0).astype(np.float32)
    color = rgb.copy()

    # 가장자리: 외곽선 색과 흰 배경이 섞인 픽셀. 근처의 가장 진한 색을 기준으로
    # 섞인 비율만큼 투명하게 하고, 섞인 흰색을 빼서 원래 색으로 되돌린다 (흰 테두리 방지).
    near = ndimage.binary_dilation(bgmask, iterations=EDGE) & ~bgmask
    if edge > EDGE:
        # 넓게 처리할 때는 외곽선 "바깥"의 옅은 빛 번짐만: 배경에서 밝은 픽셀로만 이어 갈 수 있는 곳
        # (진한 외곽선이 막아서 그림 안쪽의 밝은 부분은 건드리지 않는다)
        lab2, _ = ndimage.label((dist < 150) | outer)
        out_ids = np.unique(lab2[outer])
        reach = np.isin(lab2, out_ids[out_ids > 0])
        near |= ndimage.binary_dilation(bgmask, iterations=edge) & reach & ~bgmask
    ref = ndimage.maximum_filter(np.where(bgmask, 0, dist), size=2 * edge + 3)
    a = np.clip(dist / np.maximum(ref, 1.0), 0.0, 1.0)
    a[a < 0.04] = 0.0
    alpha[near] = a[near]
    an = np.maximum(a[near], 1e-3)[:, None]
    color[near] = np.clip(bg + (rgb[near] - bg) / an, 0, 255)

    if tint_color is not None and tintmask.any():
        # 색 바닥 영역과 그 가장자리: 반투명한 색을 "아래에" 깔고 그림을 위에 겹친다.
        # (룬 글자 둘레의 섞인 픽셀도 흰 테두리 없이 색 바닥 위에 자연스럽게 얹힌다)
        zone = ndimage.binary_dilation(tintmask, iterations=edge + 1) & ~outer
        a0 = alpha[zone][:, None]
        ta = tint_alpha
        new_a = a0 + (1 - a0) * ta
        tc = np.array(tint_color, np.float32)
        color[zone] = (a0 * color[zone] + (1 - a0) * ta * tc) / np.maximum(new_a, 1e-3)
        alpha[zone] = new_a[:, 0]

    out = np.dstack([color, alpha * 255.0])
    return clean_specks(out, notes)


def clean_specks(rgba, notes):
    """배경에 남은 작은 점과, 오른쪽 아래 구석의 작은 표시(워터마크)를 지운다."""
    h, w = rgba.shape[:2]
    visible = rgba[..., 3] > 5
    labels, n = ndimage.label(visible, structure=np.ones((3, 3)))
    if n <= 1:
        return rgba
    idx = np.arange(1, n + 1)
    sizes = ndimage.sum(visible, labels, idx)
    biggest = sizes.max()
    total = sizes.sum()
    boxes = ndimage.find_objects(labels)
    drop = []
    specks = 0
    watermark = False
    for i, (size, box) in enumerate(zip(sizes, boxes), start=1):
        if size < biggest * 0.002:
            drop.append(i)
            specks += 1
        elif (size < total * 0.03 and box[0].start >= h * 0.85 and box[1].start >= w * 0.85):
            drop.append(i)
            watermark = True
    if drop:
        rgba[np.isin(labels, drop), 3] = 0
    if watermark:
        notes.append("오른쪽 아래 구석의 작은 표시(제미나이 워터마크로 보임)를 지웠습니다.")
    if specks:
        notes.append(f"배경에 남은 작은 점 {specks}개를 지웠습니다.")
    return rgba


def glow_to_alpha(rgba):
    """검은 배경의 흰 효과 그림: 밝은 곳은 불투명, 어두운 곳은 투명하게."""
    rgb = rgba[..., :3].astype(np.float32)
    bg = background_color(rgb)
    if bg.max() > 60:
        raise Skip("효과 그림(흰색)은 검은 배경으로 만들어야 합니다. "
                   "흰 배경에서는 그림이 배경과 같이 지워집니다. 프롬프트를 'plain solid black background'로 다시 만드세요.")
    level = float(bg.max())
    a = np.clip((rgb.max(axis=2) - level) / (255.0 - level), 0.0, 1.0)
    color = np.clip((rgb - level) / np.maximum(a, 1e-3)[..., None], 0, 255)
    return np.dstack([color, a * 255.0])


def mirror_fix_watermark(rgba, notes):
    """오른쪽 아래 구석에서, 거울 위치(왼쪽 아래)보다 눈에 띄게 밝은 픽셀(워터마크)만 거울 쪽 색으로 덮는다."""
    h, w = rgba.shape[:2]
    bw, bh = int(w * 0.20), int(h * 0.15)
    right = rgba[h - bh:, w - bw:]
    mirror = rgba[h - bh:, :bw][:, ::-1]
    lum = lambda a: a[..., :3].mean(axis=2)
    mask = (lum(right) - lum(mirror)) > 20
    mask = ndimage.binary_opening(mask, iterations=1)             # 1~2px 잡음은 무시
    if mask.sum() < bw * bh * 0.002:
        return rgba
    mask = ndimage.binary_dilation(mask, iterations=3)            # 워터마크 가장자리 번짐까지
    right[mask] = mirror[mask]
    notes.append(f"오른쪽 아래 워터마크 자리({int(mask.sum())}px)를 왼쪽 아래 구석을 비춰 덮었습니다.")
    return rgba


def crop_with_margin(rgba, margin=MARGIN):
    visible = rgba[..., 3] > 8
    if not visible.any():
        raise Skip("지우고 나니 남은 그림이 없습니다. 배경과 그림 색이 너무 비슷한지 확인하세요.")
    ys, xs = np.nonzero(visible)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    bh, bw = y1 - y0, x1 - x0
    pad = round(margin * max(bw, bh))
    if margin > 0:
        pad = max(2, pad)
    out = np.zeros((bh + 2 * pad, bw + 2 * pad, 4), np.float32)
    out[pad:pad + bh, pad:pad + bw] = rgba[y0:y1, x0:x1]
    return out


def to_image(rgba, max_side):
    arr = np.clip(np.rint(rgba), 0, 255).astype(np.uint8)
    arr[arr[..., 3] == 0, :3] = 0          # 완전히 투명한 곳의 색은 비워 파일을 작게
    im = Image.fromarray(arr, "RGBA")
    if max_side and max(im.size) > max_side:
        s = max_side / max(im.size)
        size = (max(1, round(im.width * s)), max(1, round(im.height * s)))
        # 투명 가장자리가 어두워지지 않게 미리 곱한 알파(RGBa)로 줄인다
        im = im.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")
    return im


def save_image(im, dest, quality, notes):
    """WebP 로 저장하고, 예전 형식(PNG)으로 저장해 둔 같은 이름의 게임용 그림이 있으면 지운다."""
    im.save(dest, "WEBP", quality=quality, method=4)
    old = dest.with_suffix(".png")
    if dest.suffix != ".png" and old.exists():
        old.unlink()
        notes.append(f"예전 형식의 assets/images/{old.name} 는 지웠습니다 (원본은 assets/raw 에 그대로).")
    kb = dest.stat().st_size / 1024
    notes.append(f"{dest.name} {kb:.0f}KB (WebP 품질 {quality})")


def arena_layout():
    """config.js 에서 배경 칸 크기와 강 위치를 읽는다. 못 읽으면 지금 기본값."""
    vals = {"WIDTH": 720, "ARENA_TOP": 0, "ARENA_BOTTOM": 1040, "RIVER_Y": 520}
    try:
        text = (ROOT / "js" / "config.js").read_text(encoding="utf-8")
        for name in vals:
            m = re.search(rf"\b{name}\s*:\s*(\d+)", text)
            if m:
                vals[name] = int(m.group(1))
    except OSError:
        pass
    h = vals["ARENA_BOTTOM"] - vals["ARENA_TOP"]
    return vals["WIDTH"] / h, (vals["RIVER_Y"] - vals["ARENA_TOP"]) / h


def game_layout():
    """config.js 에서 전장 크기·강·다리·본진 탑 y 를 읽는다. 못 읽으면 지금 기본값."""
    out = {"WIDTH": 720, "ARENA_TOP": 0, "ARENA_BOTTOM": 1040, "RIVER_Y": 520,
           "BRIDGES": (165, 555), "MAIN_Y": (118, 922)}
    try:
        text = (ROOT / "js" / "config.js").read_text(encoding="utf-8")
        for name in ("WIDTH", "ARENA_TOP", "ARENA_BOTTOM", "RIVER_Y"):
            m = re.search(rf"\b{name}\s*:\s*(\d+)", text)
            if m:
                out[name] = int(m.group(1))
        m = re.search(r"BRIDGES\s*:\s*\[\s*(\d+)\s*,\s*(\d+)\s*\]", text)
        if m:
            out["BRIDGES"] = (int(m.group(1)), int(m.group(2)))
        e = re.search(r"enemy:\s*\[\{\s*kind:\s*'main',\s*x:\s*\d+,\s*y:\s*(\d+)", text)
        p = re.search(r"player:\s*\[\{\s*kind:\s*'main',\s*x:\s*\d+,\s*y:\s*(\d+)", text)
        if e and p:
            out["MAIN_Y"] = (int(e.group(1)), int(p.group(1)))
    except OSError:
        pass
    return out


def fit_arena(path, dest, notes, feat):
    """그림의 다리·받침·물길을 게임의 다리·탑·강 자리에 맞춰 늘려서 저장한다.
    가로: 왼쪽·오른쪽 다리 → 게임 다리 x (한 배율로 고르게).
    세로: 물길 → 게임 강 y, 위 본진 받침 → 상대 본진 y, 아래 본진 받침 → 내 본진 y.
          강 위·아래를 따로 늘린다 (그림이 살짝 위에서 본 모양이라 위쪽 받침이 강에서 더 멀다).
          꺾이는 줄은 강 한가운데라 물결 띠에 묻혀 보이지 않는다."""
    src = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    h, w = src.shape[:2]
    L = game_layout()
    top0, bottom0 = L["ARENA_TOP"], L["ARENA_BOTTOM"]
    gw, gh = L["WIDTH"], bottom0 - top0
    ow, oh = ARENA_OUT
    # 가로: 게임 x → 그림 x
    lx, rx = feat["lanes"][0] * w, feat["lanes"][1] * w
    bl, br = L["BRIDGES"]
    sx = (rx - lx) / (br - bl)                       # 그림 px / 게임 단위
    def img_x(gx):
        return lx + (gx - bl) * sx
    # 세로: 게임 y → 그림 y (강 위·아래 두 조각)
    ry = feat["river"] * h
    ty, by = feat["main"][0] * h, feat["main"][1] * h
    river = L["RIVER_Y"]
    s_top = (ry - ty) / (river - L["MAIN_Y"][0])
    s_bot = (by - ry) / (L["MAIN_Y"][1] - river)
    def img_y(gy):
        return np.where(gy < river, ry - (river - gy) * s_top, ry + (gy - river) * s_bot)
    gx = (np.arange(ow) + 0.5) * gw / ow
    gy = top0 + (np.arange(oh) + 0.5) * gh / oh
    X = np.broadcast_to(img_x(gx)[None, :] - 0.5, (oh, ow))
    Y = np.broadcast_to(img_y(gy)[:, None] - 0.5, (oh, ow))
    x0, x1 = float(X.min()), float(X.max())
    y0, y1 = float(Y.min()), float(Y.max())
    if x0 < -1 or y0 < -1 or x1 > w or y1 > h:
        notes.append(f"! 그림 밖까지 늘려야 해서 가장자리 색을 늘려 채웠습니다 (x {x0:.0f}~{x1:.0f}, y {y0:.0f}~{y1:.0f} / {w}x{h})")
    out = np.zeros((oh, ow, 3), np.float32)
    for c in range(3):
        out[..., c] = ndimage.map_coordinates(src[..., c], [Y, X], order=3, mode="nearest")
    im = Image.fromarray(np.clip(np.rint(out), 0, 255).astype(np.uint8), "RGB")
    save_image(im, dest, ARENA_WEBP_QUALITY, notes)
    ux = 1 / sx
    notes.append(f"쓴 범위: 가로 {x0 / w * 100:.1f}%~{x1 / w * 100:.1f}%, 세로 {y0 / h * 100:.1f}%~{y1 / h * 100:.1f}%")
    notes.append(f"배율(게임 단위/그림 px): 가로 {ux:.3f}, 세로 위 {1 / s_top:.3f} · 아래 {1 / s_bot:.3f} "
                 f"(가로 대비 세로 위 {1 / s_top / ux * 100:.0f}% · 아래 {1 / s_bot / ux * 100:.0f}%)")
    notes.append(f"다리 {feat['lanes'][0] * 100:.1f}%·{feat['lanes'][1] * 100:.1f}% → x {bl}·{br}, "
                 f"물길 {feat['river'] * 100:.1f}% → y {river}, 본진 받침 {feat['main'][0] * 100:.1f}%·{feat['main'][1] * 100:.1f}% "
                 f"→ y {L['MAIN_Y'][0]}·{L['MAIN_Y'][1]}")
    return f"{w}x{h} → {ow}x{oh}  다리·받침·물길을 게임 자리에 맞춰 늘림"


def find_river(rgb):
    """그림 가운데 열에서 파란 물이 가장 길게 이어지는 줄 묶음의 가운데 y. 못 찾으면 None."""
    h, w = rgb.shape[:2]
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    water = (b > 180) & (b > r + 60) & (b > g + 10)
    frac = water[:, int(w * 0.3):int(w * 0.7)].mean(axis=1)
    best, start = (0, 0), None
    for y in range(int(h * 0.3), int(h * 0.7) + 1):       # 위아래 끝의 하늘은 빼고
        if y < int(h * 0.7) and frac[y] > 0.3:
            start = y if start is None else start
        elif start is not None:
            if y - start > best[1] - best[0]:
                best = (start, y)
            start = None
    if best[1] - best[0] < h * 0.01:
        return None
    return (best[0] + best[1] - 1) / 2


def prepare_arena(path, dest, notes):
    src = Image.open(path)
    src.load()
    im = src.convert("RGB")
    w, h = im.size
    ratio, river_target = arena_layout()

    if ARENA_RIVER_OVERRIDE is not None:
        river = ARENA_RIVER_OVERRIDE * h
        notes.append(f"물길 위치: 직접 지정한 값 {ARENA_RIVER_OVERRIDE * 100:.1f}% 사용")
    else:
        river = find_river(np.asarray(im).astype(int))
        if river is None:
            notes.append("! 물길(가운데 파란 띠)을 찾지 못해 가운데 기준으로 잘랐습니다. "
                         "강과 어긋나면 ARENA_RIVER_OVERRIDE 에 물길 위치(예: 0.49)를 적으세요.")
            river = river_target * h

    # 물길이 river_target 위치에 오도록 하면서 그림 안에서 가장 크게 자를 수 있는 세로 길이
    ch = min(h, river / river_target, (h - river) / (1 - river_target), w / ratio)
    ch = int(ch / max(1.0, ARENA_ZOOM))        # 확대: 같은 비율로 더 작게 잘라 가운데만 남긴다
    cw = int(round(ch * ratio))
    top = int(round(river - river_target * ch))
    top = max(0, min(h - ch, top))
    left = (w - cw) // 2
    save_image(im.crop((left, top, left + cw, top + ch)), dest, ARENA_WEBP_QUALITY, notes)

    notes.append(f"물길 세로 {river / h * 100:.1f}% → 잘라서 {(river - top) / ch * 100:.1f}% "
                 f"(게임의 강 {river_target * 100:.1f}%)")
    notes.append(f"잘라낸 양: 위 {top}, 아래 {h - top - ch}, 왼쪽 {left}, 오른쪽 {w - left - cw} px")
    zoom = f", {ARENA_ZOOM}배 확대" if ARENA_ZOOM > 1.0 else ""
    return f"{w}x{h} → {cw}x{ch}  배경 칸 비율({ratio:.3f})에 맞게 자름{zoom}"


def process(path):
    key = path.stem.lower()
    dest = OUT_DIR / f"{key}{OUT_EXT}"
    notes = []

    if key in ARENA_KEYS:
        if key in ARENA_FEATURES:
            return fit_arena(path, dest, notes, ARENA_FEATURES[key]), notes
        return prepare_arena(path, dest, notes), notes

    src = Image.open(path)
    src.load()
    rgba = np.asarray(src.convert("RGBA")).astype(np.float32)
    h, w = rgba.shape[:2]

    if looks_like_checkerboard(rgba[..., :3]):
        raise Skip("체크무늬가 그림으로 그려져 있습니다 (진짜 투명이 아님). "
                   "제미나이에서 'plain solid white background'로 다시 만드세요.")

    band = outer_band(h, w, max(2, int(min(h, w) * 0.03)))
    already_clear = (rgba[..., 3][band] < 16).mean() > 0.5

    if already_clear:
        done = "이미 투명해서 배경 지우기 생략"
    elif key in GLOW:
        rgba = glow_to_alpha(rgba)
        done = "검은 배경을 투명하게"
    else:
        rgba = remove_white_background(rgba, notes, keep_enclosed=key in KEEP_ENCLOSED_WHITE,
                                       tint_color=TINT_ENCLOSED_WHITE.get(key),
                                       edge=SOFT_EDGE_BY_KEY.get(key, EDGE),
                                       interior=INTERIOR_ENCLOSED_WHITE.get(key))
        done = "흰 배경 지움"

    if key in CARD_BOOST:
        rgba = card_boost(rgba, CARD_BOOST[key], notes)
    if key in CENTER_WHITE_GLOW:
        rgba = center_white_glow(rgba, np.asarray(src.convert("RGB")).astype(np.float32), CENTER_WHITE_GLOW[key], notes)
    if key in MIRROR_FIX_WATERMARK:
        rgba = mirror_fix_watermark(rgba, notes)
    margin = MARGIN_BY_KEY.get(key, MARGIN)
    im = to_image(crop_with_margin(rgba, margin), MAX_SIDE[key])
    save_image(im, dest, WEBP_QUALITY, notes)
    how = f"여백 {margin * 100:.0f}%로 자름" if margin > 0 else "여백 없이 바짝 자름"
    return f"{w}x{h} → {im.width}x{im.height}  {done}, {how}", notes


def main(args):
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for name in KEEP_ENCLOSED_WHITE:
        if name not in MAX_SIDE:
            print(f"! KEEP_ENCLOSED_WHITE 의 '{name}' 은(는) 게임이 쓰는 그림 이름이 아닙니다 (오타?).")

    files = sorted(p for p in RAW_DIR.iterdir() if p.is_file() and p.suffix.lower() in EXTS)
    if args:
        wanted = {Path(a).stem.lower() for a in args}
        files = [p for p in files if p.stem.lower() in wanted]
        for name in sorted(wanted - {p.stem.lower() for p in files}):
            print(f"[{name}] assets/raw 에 이 이름의 그림이 없습니다.")
    if not files:
        print("assets/raw 에 처리할 그림이 없습니다. 제미나이 그림을 정해진 이름(예: unit_swordsman.png)으로 넣어 주세요.")
        return

    # 같은 이름이 확장자만 다르게 두 개 있으면 하나만 쓴다
    seen = {}
    for p in files:
        k = p.stem.lower()
        if k in seen:
            print(f"[{k}] 같은 이름의 파일이 여러 개라 {seen[k].name} 만 씁니다 ({p.name} 무시).")
            continue
        seen[k] = p

    saved = skipped = 0
    for key, path in seen.items():
        if key not in MAX_SIDE:
            guess = difflib.get_close_matches(key, MAX_SIDE, n=1)
            hint = f" 혹시 '{guess[0]}'?" if guess else ""
            print(f"[{key}] 건너뜀: 게임이 쓰는 그림 이름이 아닙니다.{hint}")
            skipped += 1
            continue
        try:
            summary, notes = process(path)
        except Skip as e:
            print(f"[{key}] ! 경고: {e}")
            print(f"[{key}] 저장하지 않았습니다.")
            skipped += 1
            continue
        except Exception as e:  # 깨진 파일 등
            print(f"[{key}] 건너뜀: 그림을 처리하지 못했습니다 ({e})")
            skipped += 1
            continue
        print(f"[{key}] {summary}")
        for n in notes:
            print(f"    {n}")
        saved += 1

    print(f"\n저장 {saved}개 → assets/images/   건너뜀 {skipped}개")
    missing = [k for k in MAX_SIDE if not (OUT_DIR / f"{k}{OUT_EXT}").exists()]
    if missing:
        print(f"아직 그림이 없어 도형으로 나오는 것 {len(missing)}개: {', '.join(missing)}")
        print("  (js/art.js 의 SHAPE_ONLY 에 있는 키는 일부러 도형을 쓰는 것)")
    print("게임을 새로고침해서 확인하세요.")


if __name__ == "__main__":
    main(sys.argv[1:])
