"""
랜덤 로얄 전용 효과음을 코드로 합성한다 (RR-12). 녹음·외부 파일 없이 사인파·삼각파·잡음만으로 만든다.
이 프로젝트가 직접 만든 소리라 CC0(퍼블릭 도메인)로 공개한다 → CREDITS.md.

사용법 (random-royale 폴더에서):
    python tools/make_sfx.py            # 모두
    python tools/make_sfx.py coin       # 하나만

만드는 파일 (assets/sounds/, mp3 48kHz 모노):
    coin          동전 받기 (높은 종소리 두 번)
    levelup       레벨업 팡파르 (도-미-솔-도 + 반짝)
    new_card      새 카드 징글 (위로 오르는 종소리 + 반짝임)
    new_arena     새 아레나 징글 (밝은 화음 진행)
    ui_soft       부드러운 버튼 누름 (짧은 '퐁')
    tower_wake    본진 탑 깨어남 (낮은 뿔피리처럼 차오름)
    double_energy 에너지 2배 (위로 쓸어 올리는 바람 + 종)
    overtime      연장전 시작 (북 한 번 + 오르는 음)

필요한 것: pip install numpy, 그리고 ffmpeg (mp3 로 바꿀 때)
"""
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "sounds"
SR = 48000


def t_of(sec):
    return np.arange(int(SR * sec)) / SR


def env(n, a=0.005, d=0.3, curve=4.0):
    """빠르게 올라가고(a 초) 지수로 줄어드는 엔벨로프"""
    t = np.arange(n) / SR
    att = np.clip(t / max(a, 1e-4), 0, 1)
    dec = np.exp(-curve * np.clip(t - a, 0, None) / max(d, 1e-4))
    return att * dec


def note(freq, sec, kind="sine", a=0.005, d=None, vol=1.0, partials=None):
    """한 음. kind: sine / tri / bell(배음이 있는 종소리) / soft(삼각+사인)"""
    t = t_of(sec)
    d = d if d is not None else sec * 0.6
    if kind == "tri":
        w = 2 / np.pi * np.arcsin(np.sin(2 * np.pi * freq * t))
    elif kind == "bell":
        parts = partials or [(1, 1.0), (2.0, 0.45), (3.01, 0.22), (4.2, 0.12)]
        w = sum(amp * np.sin(2 * np.pi * freq * m * t) * np.exp(-t * (2 + m * 3)) for m, amp in parts)
    elif kind == "soft":
        w = 0.6 * np.sin(2 * np.pi * freq * t) + 0.4 * 2 / np.pi * np.arcsin(np.sin(2 * np.pi * freq * t))
    else:
        w = np.sin(2 * np.pi * freq * t)
    return w * env(len(t), a, d) * vol


def place(buf, sig, at):
    i = int(at * SR)
    end = min(len(buf), i + len(sig))
    buf[i:end] += sig[: end - i]


def lowpass(x, cut):
    """한 극 저역 통과 (부드럽게)"""
    a = np.exp(-2 * np.pi * cut / SR)
    y = np.zeros_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc = (1 - a) * v + a * acc
        y[i] = acc
    return y


def room(x, delay=0.045, fb=0.32, mix=0.25):
    """짧은 울림 (되먹임 지연 몇 개)"""
    y = x.copy()
    for dl, g in [(delay, fb), (delay * 1.7, fb * 0.8), (delay * 2.9, fb * 0.6)]:
        n = int(dl * SR)
        e = np.zeros_like(x)
        e[n:] = x[:-n] * g
        y += e * mix / 0.3
    return y


def noise(sec, seed=1):
    rng = np.random.default_rng(seed)  # 정해진 씨앗: 다시 만들어도 같은 소리
    return rng.uniform(-1, 1, int(SR * sec))


N = {"C5": 523.25, "D5": 587.33, "E5": 659.25, "F5": 698.46, "G5": 783.99, "A5": 880.0, "B5": 987.77,
     "C6": 1046.5, "D6": 1174.66, "E6": 1318.51, "G6": 1567.98, "B6": 1975.53, "C4": 261.63, "E4": 329.63,
     "G4": 392.0, "F4": 349.23, "A4": 440.0, "B4": 493.88, "D4": 293.66, "G3": 196.0, "C3": 130.81, "A2": 110.0, "E3": 164.81}


def coin():
    b = np.zeros(int(SR * 0.45))
    place(b, note(N["E6"], 0.12, "bell", d=0.08, vol=0.7), 0.0)
    place(b, note(N["B6"], 0.38, "bell", d=0.25, vol=0.8), 0.07)
    return room(b, 0.03, 0.25, 0.15)


def levelup():
    b = np.zeros(int(SR * 1.5))
    seq = [("C5", 0.0), ("E5", 0.11), ("G5", 0.22), ("C6", 0.33)]
    for k, at in seq:
        place(b, note(N[k], 0.3, "soft", d=0.18, vol=0.55), at)
        place(b, note(N[k] * 2, 0.25, "bell", d=0.15, vol=0.18), at)
    # 마지막 화음 길게
    for k in ["C5", "E5", "G5", "C6"]:
        place(b, note(N[k], 1.0, "soft", a=0.01, d=0.7, vol=0.28), 0.45)
    # 반짝
    for i, k in enumerate(["G6", "E6", "C6", "G6"]):
        place(b, note(N[k] * 2, 0.15, "bell", d=0.1, vol=0.12), 0.5 + i * 0.07)
    return room(b, 0.05, 0.3, 0.3)


def new_card():
    b = np.zeros(int(SR * 1.1))
    for i, k in enumerate(["G5", "B5", "D6", "G6"]):
        place(b, note(N[k], 0.4, "bell", d=0.3, vol=0.55), i * 0.07)
    for i in range(8):  # 반짝임 (높은 종 빠르게)
        f = N["G6"] * (1.0 + 0.12 * (i % 4))
        place(b, note(f, 0.12, "bell", d=0.08, vol=0.12), 0.32 + i * 0.05)
    place(b, note(N["G5"], 0.8, "soft", a=0.02, d=0.5, vol=0.25), 0.28)
    return room(b, 0.05, 0.3, 0.3)


def new_arena():
    b = np.zeros(int(SR * 1.9))
    chords = [(["C4", "E4", "G4", "C5"], 0.0, 0.35), (["F4", "A4", "C5", "F5"], 0.32, 0.35),
              (["G4", "B4", "D5", "G5"], 0.64, 0.35), (["C4", "E4", "G4", "C5", "E5"], 0.96, 0.9)]
    for keys, at, ln in chords:
        for k in keys:
            place(b, note(N[k], ln + 0.2, "tri", a=0.02, d=ln, vol=0.16), at)
            place(b, note(N[k] * 2, ln, "sine", a=0.01, d=ln * 0.6, vol=0.05), at)
    # 북 (마지막 화음)
    th = note(70, 0.35, "sine", a=0.002, d=0.12, vol=0.6) + lowpass(noise(0.35, 3), 900) * env(int(SR * 0.35), 0.001, 0.05) * 0.25
    place(b, th, 0.96)
    return room(b, 0.06, 0.3, 0.3)


def ui_soft():
    t = t_of(0.09)
    f = 520 - 260 * (t / 0.09)          # 520 → 260 Hz 로 내려가는 '퐁'
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * env(len(t), 0.002, 0.03, 3)
    return lowpass(s, 2500) * 0.9


def tower_wake():
    t = t_of(0.9)
    sw = 1 + 0.06 * (t / 0.9)            # 살짝 올라가는 음
    w = np.zeros_like(t)
    for m, amp in [(1, 1.0), (2, 0.5), (3, 0.33), (4, 0.2), (5, 0.12)]:
        w += amp * np.sin(2 * np.pi * N["A2"] * m * sw * t)
    w += 0.5 * np.sin(2 * np.pi * N["E3"] * sw * t)
    e = np.clip(t / 0.35, 0, 1) * np.exp(-np.clip(t - 0.5, 0, None) * 5)
    return room(lowpass(w * e * 0.35, 1400), 0.07, 0.35, 0.3)


def double_energy():
    b = np.zeros(int(SR * 1.0))
    n = noise(0.6, 5)
    # 위로 쓸어 올리는 바람: 저역 통과 차단 주파수를 올린다
    out = np.zeros_like(n)
    acc = 0.0
    for i, v in enumerate(n):
        cut = 300 + 5000 * (i / len(n)) ** 2
        a = np.exp(-2 * np.pi * cut / SR)
        acc = (1 - a) * v + a * acc
        out[i] = acc
    whoosh = out * np.clip(np.arange(len(n)) / (SR * 0.45), 0, 1) * np.exp(-np.clip(np.arange(len(n)) / SR - 0.45, 0, None) * 18)
    place(b, whoosh * 0.9, 0.0)
    for i, k in enumerate(["C6", "E6", "G6"]):
        place(b, note(N[k], 0.45, "bell", d=0.3, vol=0.4), 0.42 + i * 0.06)
    return room(b, 0.04, 0.25, 0.2)


def overtime():
    b = np.zeros(int(SR * 1.2))
    th = note(60, 0.5, "sine", a=0.002, d=0.18, vol=0.9) + lowpass(noise(0.5, 7), 700) * env(int(SR * 0.5), 0.001, 0.07) * 0.4
    place(b, th, 0.0)
    t = t_of(0.7)
    f = N["G4"] * (1 + 0.5 * (t / 0.7))  # 오르는 음
    s = 2 / np.pi * np.arcsin(np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.clip(t / 0.1, 0, 1) * np.exp(-np.clip(t - 0.45, 0, None) * 9)
    place(b, lowpass(s, 3000) * 0.3, 0.18)
    place(b, note(N["G5"], 0.4, "bell", d=0.25, vol=0.35), 0.82)
    return room(b, 0.05, 0.3, 0.25)


SOUNDS = {"coin": coin, "levelup": levelup, "new_card": new_card, "new_arena": new_arena, "ui_soft": ui_soft,
          "tower_wake": tower_wake, "double_energy": double_energy, "overtime": overtime}
# 목표 최고 음량 (dBFS): 기존 Kenney 소리들과 비슷하게, 너무 크지 않게
PEAK_DB = {"ui_soft": -10.0, "coin": -9.0, "tower_wake": -11.0, "double_energy": -9.5, "new_arena": -6.0, "overtime": -7.0}


def save(name, x):
    peak = np.max(np.abs(x)) or 1.0
    target = 10 ** (PEAK_DB.get(name, -8.0) / 20)
    # 끝을 짧게 페이드 (딸깍 소리 방지)
    fade = int(SR * 0.02)
    x = x.copy()
    x[-fade:] *= np.linspace(1, 0, fade)
    pcm = np.clip(x / peak * target, -1, 1)
    wav = OUT / f"{name}.wav"
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((pcm * 32767).astype(np.int16).tobytes())
    mp3 = OUT / f"{name}.mp3"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-ac", "1", "-b:a", "96k", str(mp3)], check=True)
    wav.unlink()
    print(f"  assets/sounds/{name}.mp3 ({len(x) / SR:.2f}초)")


def main():
    names = sys.argv[1:] or list(SOUNDS)
    for n in names:
        if n not in SOUNDS:
            print("모르는 이름:", n, "→", ", ".join(SOUNDS))
            continue
        save(n, SOUNDS[n]())


if __name__ == "__main__":
    main()
