"""게임 글꼴 만들기: 주아체(Jua, OFL)에서 게임에 실제로 쓰는 글자만 골라 작은 woff2 로 저장한다.

  python tools/make_font.py

- js/ 아래 모든 .js 파일의 따옴표 안 글자(와 index.html) + 영문·숫자·기호를 모아서 담는다.
  화면 글자를 새로 넣었으면 이걸 다시 돌려야 새 글자도 주아체로 나온다
  (빠진 글자는 폰 기본 글꼴로 나온다. 닉네임처럼 사람이 직접 쓰는 글자가 그렇다).
- 원본 글꼴은 assets/raw/fonts/Jua-Regular.ttf (없으면 Google Fonts 저장소에서 받는다, 약 2MB, 저장소에는 안 올라감)
- 필요: pip install fonttools brotli
"""
import glob
import os
import re
import sys
import urllib.request

from fontTools import subset

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets', 'raw', 'fonts', 'Jua-Regular.ttf')
SRC_URL = 'https://github.com/google/fonts/raw/main/ofl/jua/Jua-Regular.ttf'
OUT = os.path.join(ROOT, 'assets', 'fonts', 'jua-game.woff2')


def collect_text():
    files = glob.glob(os.path.join(ROOT, 'js', '**', '*.js'), recursive=True) + [os.path.join(ROOT, 'index.html')]
    chars = set(chr(c) for c in range(0x20, 0x7f))  # 영문·숫자·기호 전부
    chars |= set('·…★☆✓‹›→←↑↓×÷「」『』《》【】○●◆◇■□▲△▼▽♥♡')
    for f in files:
        with open(f, encoding='utf-8') as fh:
            src = fh.read()
        if f.endswith('.js'):
            # 화면에 나오는 글자는 따옴표 안에 있다 (주석 글자는 빼서 용량을 줄인다)
            src = re.sub(r'/\*.*?\*/', '', src, flags=re.S)
            src = re.sub(r'(^|[^:\\])//[^\n]*', r'\1', src)
            strings = re.finditer(r"'(?:\\.|[^'\\\n])*'|\"(?:\\.|[^\"\\\n])*\"|`(?:\\.|[^`\\])*`", src)
            src = ''.join(m.group(0) for m in strings)
        chars |= set(src)
    # 글꼴에 들어갈 수 있는 글자만 (줄바꿈·이모지 등은 빼도 됨)
    return ''.join(sorted(ch for ch in chars if ch.isprintable() and ord(ch) < 0x10000))


def main():
    if not os.path.exists(SRC):
        os.makedirs(os.path.dirname(SRC), exist_ok=True)
        print('원본 글꼴 받는 중:', SRC_URL)
        urllib.request.urlretrieve(SRC_URL, SRC)
    text = collect_text()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.layout_features = ['*']
    opts.name_IDs = ['*']
    opts.notdef_outline = True
    font = subset.load_font(SRC, opts)
    sub = subset.Subsetter(opts)
    sub.populate(text=text)
    sub.subset(font)
    subset.save_font(font, OUT, opts)
    hangul = sum(1 for ch in text if '가' <= ch <= '힣')
    print(f'{OUT}: {os.path.getsize(OUT) // 1024} KB, 글자 {len(text)}개 (한글 {hangul}자)')


if __name__ == '__main__':
    sys.exit(main())
