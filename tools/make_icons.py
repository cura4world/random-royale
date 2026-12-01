"""
앱 아이콘 하나(assets/icon/app_icon.png, 1024x1024)로 홈 화면·브라우저용 아이콘을 모두 만든다.

사용법 (random-royale 폴더에서):
    python tools/make_icons.py

만드는 파일 (icons/ 폴더, favicon.ico 는 맨 위 폴더)
    icon-192.png, icon-512.png           일반 아이콘 (둥근 모서리, 바깥은 투명: PC 앱 목록·바로가기)
    icon-maskable-192.png, -512.png      안드로이드가 동그라미·둥근 네모로 잘라 쓰는 아이콘 (꽉 찬 네모)
    apple-touch-icon.png (180)           아이폰 "홈 화면에 추가"
    favicon-32.png, ../favicon.ico       브라우저 탭 아이콘 (16·32·48)

- 그림이 가장자리까지 꽉 찬 아이콘이라 maskable 도 같은 그림을 쓴다. 가운데 80% 원(얼굴)은
  잘리지 않고, 오른쪽 아래 방패 끝이 조금 잘린다.
- 오른쪽 아래의 작은 제미나이 워터마크(반짝이)는 주변 색으로 메워서 지운다. 원본은 그대로 둔다.

필요한 것: pip install pillow numpy opencv-python
"""
import sys
from pathlib import Path

try:
    import numpy as np
    from PIL import Image, ImageDraw
    import cv2
except ImportError as e:
    print(f"필요한 파이썬 패키지가 없습니다: {e.name}")
    print("    pip install pillow numpy opencv-python")
    sys.exit(1)

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "icon" / "app_icon.png"
OUT = ROOT / "icons"


def remove_corner_watermark(im):
    """오른쪽 아래 구석(가로·세로 22%)에서 둘레보다 밝은 작은 반짝이를 찾아 주변 색으로 메운다."""
    a = np.asarray(im.convert("RGB"))
    h, w = a.shape[:2]
    y0, x0 = int(h * 0.78), int(w * 0.78)
    box = a[y0:, x0:].astype(np.int16)
    lum = box.mean(axis=2)
    # 둘레(큰 흐림)보다 확 밝고 채도가 낮은(희끄무레한) 픽셀 = 반짝이
    blur = cv2.GaussianBlur(lum.astype(np.float32), (0, 0), 9)
    sat = box.max(axis=2) - box.min(axis=2)
    mask = ((lum - blur) > 12) & (sat < 60)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8), 8)
    keep = np.zeros_like(mask)
    bh, bw = mask.shape
    for i in range(1, n):
        x, y, cw, ch, area = stats[i]
        star_like = (
            w * h * 0.0002 < area < w * h * 0.003       # 작은 덩어리
            and 0.6 < cw / ch < 1.6                      # 가로세로가 비슷하고 (길쭉한 테두리 하이라이트 제외)
            and 0.15 < area / (cw * ch) < 0.6            # 별 모양처럼 속이 비어 있고
            and x > 0 and y > 0 and x + cw < bw and y + ch < bh   # 구석 상자 가장자리에 닿지 않는 것
        )
        if star_like:
            keep |= lab == i
    if not keep.any():
        return im, 0
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
    keep = cv2.dilate(keep.astype(np.uint8), kernel, iterations=2)     # 반짝이 팔 끝과 번짐까지
    # 노랑·주황(해 문양) 위는 메우지 않는다: 메우면 해 끝이 뭉개진다. 회색 방패 위의 반짝이만 지운다.
    r, b = box[..., 0], box[..., 2]
    keep = keep.astype(bool) & ~(r > b + 40)
    full = np.zeros((h, w), np.uint8)
    full[y0:, x0:] = keep.astype(np.uint8) * 255
    fixed = cv2.inpaint(a, full, 6, cv2.INPAINT_TELEA)
    return Image.fromarray(fixed), int(keep.sum())


def main():
    if not SRC.exists():
        print(f"아이콘 원본이 없습니다: {SRC}")
        sys.exit(1)
    OUT.mkdir(exist_ok=True)
    src = Image.open(SRC).convert("RGB")       # 아이콘은 투명 없이 꽉 찬 그림
    src, fixed = remove_corner_watermark(src)
    if fixed:
        print(f"오른쪽 아래 워터마크({fixed}px)를 주변 색으로 메웠습니다.")

    def save(name, size):
        src.resize((size, size), Image.LANCZOS).save(OUT / name, optimize=True)
        print(f"  icons/{name} ({size}x{size})")

    def save_round(name, size):
        # 둥근 모서리 (반지름 22%): 4배로 그려 줄여서 가장자리를 부드럽게
        big = size * 4
        mask = Image.new("L", (big, big), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, big - 1, big - 1), radius=int(big * 0.22), fill=255)
        im = src.resize((size, size), Image.LANCZOS).convert("RGBA")
        im.putalpha(mask.resize((size, size), Image.LANCZOS))
        im.save(OUT / name, optimize=True)
        print(f"  icons/{name} ({size}x{size}, 둥근 모서리)")

    save_round("icon-192.png", 192)
    save_round("icon-512.png", 512)
    save("icon-maskable-192.png", 192)
    save("icon-maskable-512.png", 512)
    save("apple-touch-icon.png", 180)
    save("favicon-32.png", 32)
    src.resize((48, 48), Image.LANCZOS).save(ROOT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    print("  favicon.ico (16·32·48)")


if __name__ == "__main__":
    main()
