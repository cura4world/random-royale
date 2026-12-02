"""
링크 미리보기 그림(카카오톡·문자·SNS에 주소를 붙이면 뜨는 카드)을 만든다.

사용법 (random-royale 폴더에서):
    python tools/make_og_image.py

만드는 파일
    assets/og/og-image.jpg   1200x630 (1.91:1), 300KB 안팎

- 게임에 이미 있는 그림(경기장 배경, 용병들)과 게임 글꼴(Jua)로 만든다.
- 카카오톡이 가운데를 잘라 정사각형에 가깝게 보여 줄 때가 있어서, 이름과 주인공(검사·거인·궁수)은
  가운데 630x630 안에 둔다. 양 끝의 마법사·그리폰은 잘려도 되는 장식.
- 이 그림은 게임 안에서 쓰지 않는다. 그래서 sw.js 의 미리 저장 목록(KEEP)에 안 들어가는 assets/og/ 에 둔다.
- 그림을 바꾸면 index.html 의 og:image 주소 끝 ?v= 숫자를 올린다 (카카오톡이 옛 그림을 기억하지 않게).

필요한 것: pip install pillow numpy
"""
import sys
from pathlib import Path

try:
    import numpy as np
    from PIL import Image, ImageDraw, ImageFilter, ImageFont
except ImportError as e:
    print(f"필요한 파이썬 패키지가 없습니다: {e.name}")
    print("    pip install pillow numpy")
    sys.exit(1)

ROOT = Path(__file__).resolve().parent.parent
IMG = ROOT / "assets" / "images"
OUT = ROOT / "assets" / "og" / "og-image.jpg"
W, H = 1200, 630
SAFE = ((W - H) // 2, (W + H) // 2)   # 가운데 정사각형의 왼쪽·오른쪽 x (285, 915)

NAVY = (29, 31, 51)        # 그림 테두리 색 #1d1f33
DEEP = (11, 14, 26)        # 앱 시작 화면 색 #0b0e1a
GOLD = (255, 210, 63)      # 로비 제목 색 #ffd23f
BLUE = (59, 130, 246)      # 로비 아레나 띠 색 #3b82f6

# 글꼴: 전체 Jua(원본 폴더, 저장소에 없음) → 없으면 게임용 Jua(글자 일부만 들어 있음)
FONTS = [ROOT / "assets" / "raw" / "fonts" / "Jua-Regular.ttf", ROOT / "assets" / "fonts" / "jua-game.woff2"]


def font(size):
    for f in FONTS:
        if f.exists():
            try:
                return ImageFont.truetype(str(f), size)
            except OSError:
                continue
    print("Jua 글꼴을 열 수 없습니다:", ", ".join(str(f) for f in FONTS))
    sys.exit(1)


def background():
    """경기장 배경을 가로로 꽉 채우고, 위쪽(제목 자리)은 밤하늘색으로 덮는다."""
    bg = Image.open(IMG / "arena_bg.webp").convert("RGB")
    s = W / bg.width
    bg = bg.resize((W, round(bg.height * s)), Image.LANCZOS)
    river = round(495 * s)            # 원본에서 강이 지나는 높이
    top = river - 455                 # 강이 그림 아래쪽(용병 발밑 뒤)에 오게
    bg = bg.crop((0, top, W, top + H)).filter(ImageFilter.GaussianBlur(2.2))
    a = np.asarray(bg).astype(np.float32)

    y = np.linspace(0, 1, H)[:, None, None]
    x = np.linspace(-1, 1, W)[None, :, None]
    # 위에서 아래로: 진한 남색 → 투명 (제목이 잘 보이게)
    k = np.clip(1 - y / 0.62, 0, 1) ** 1.3 * 0.92
    a = a * (1 - k) + np.array(DEEP, np.float32) * k
    # 양옆과 아래를 조금 어둡게 (가운데로 눈이 가게)
    vig = np.clip(1 - 0.45 * np.abs(x) ** 2.2 - 0.25 * np.clip(y - 0.8, 0, 1) / 0.2, 0, 1)
    a = a * (0.78 + 0.22 * vig) * (0.7 + 0.3 * vig)
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).convert("RGBA")


def glow(canvas, box, color, alpha, blur):
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).ellipse(box, fill=color + (alpha,))
    canvas.alpha_composite(layer.filter(ImageFilter.GaussianBlur(blur)))


def unit(canvas, name, cx, foot, height, flip=False, shadow=True):
    im = Image.open(IMG / f"unit_{name}.webp").convert("RGBA")
    # 투명한 여백을 잘라 낸 뒤 키에 맞춘다
    im = im.crop(im.getbbox())
    s = height / im.height
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    if flip:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    if shadow:
        glow(canvas, (cx - im.width * 0.42, foot - 16, cx + im.width * 0.42, foot + 14), (0, 0, 0), 120, 6)
    canvas.alpha_composite(im, (round(cx - im.width / 2), round(foot - im.height)))
    return im.size


def text_center(draw, cx, cy, s, f, fill, stroke, sw, shadow=None):
    if shadow:
        dx, dy, col = shadow
        draw.text((cx + dx, cy + dy), s, font=f, fill=col, anchor="mm", stroke_width=sw, stroke_fill=col)
    draw.text((cx, cy), s, font=f, fill=fill, anchor="mm", stroke_width=sw, stroke_fill=stroke)


def main():
    c = background()

    # 용병들 뒤 금빛
    glow(c, (330, 300, 870, 640), GOLD, 90, 60)

    # 양 끝 장식 (정사각형으로 잘리면 안 보여도 되는 것)
    # (RR-11) 새 카드도 함께: 왼쪽 바위 거북·마법사, 오른쪽 망치 돌격병, 오른쪽 위 하늘의 연 궁수
    unit(c, "turtle", 130, 612, 200)
    unit(c, "mage", 236, 596, 210)
    unit(c, "charger", 1070, 606, 240, flip=True)
    unit(c, "kite", 1075, 300, 200, flip=True, shadow=False)
    # 주인공 셋 (가운데 정사각형 안): 거인·궁수 뒤, 검사 앞
    unit(c, "giant", 418, 598, 268)
    unit(c, "archer", 782, 598, 262, flip=True)
    unit(c, "swordsman", 600, 622, 300)

    d = ImageDraw.Draw(c)
    # 제목
    title = font(158)
    text_center(d, W // 2, 128, "랜덤 로얄", title, GOLD, NAVY, 15, shadow=(0, 9, (0, 0, 0)))
    # 띠: 무엇을 하는 게임인지
    sub = font(40)
    label = "실시간 1대1 카드 대결"
    tw = d.textlength(label, font=sub)
    bx0, bx1, by0, by1 = W / 2 - tw / 2 - 34, W / 2 + tw / 2 + 34, 236, 296
    d.rounded_rectangle((bx0, by0 + 5, bx1, by1 + 5), radius=30, fill=(0, 0, 0, 150))
    d.rounded_rectangle((bx0, by0, bx1, by1), radius=30, fill=BLUE + (255,), outline=NAVY + (255,), width=5)
    text_center(d, W // 2, (by0 + by1) // 2 + 1, label, sub, (255, 255, 255), NAVY, 5)

    # 중요한 것이 가운데 정사각형 안에 있는지 (제목·띠 가로 길이)
    tb = d.textbbox((W // 2, 128), "랜덤 로얄", font=title, anchor="mm", stroke_width=15)
    inside = tb[0] >= SAFE[0] and tb[2] <= SAFE[1] and bx0 >= SAFE[0] and bx1 <= SAFE[1]
    print(f"제목 x {tb[0]}~{tb[2]}, 띠 x {bx0:.0f}~{bx1:.0f}, 가운데 정사각형 x {SAFE[0]}~{SAFE[1]}: {'안에 있음' if inside else '벗어남!'}")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    rgb = c.convert("RGB")
    for q in (88, 84, 80, 76, 72):
        rgb.save(OUT, "JPEG", quality=q, optimize=True, progressive=True, subsampling=0 if q >= 84 else 2)
        if OUT.stat().st_size <= 330_000:
            break
    print(f"  {OUT.relative_to(ROOT).as_posix()} ({W}x{H}, {OUT.stat().st_size // 1024}KB, JPEG 품질 {q})")


if __name__ == "__main__":
    main()
