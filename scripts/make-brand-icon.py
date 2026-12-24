#!/usr/bin/env python3
"""生成与产品内品牌标识一致的桌面图标（白底圆角方形 + 黑色圆环与中心点）。

纯标准库实现，无第三方依赖。输出：
  resources/icons/quiet-tick-256.png
  resources/icons/quiet-tick-64.png
  resources/icons/quiet-tick.ico  (16/24/32/48/64/128/256)
"""
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'resources' / 'icons'

# 与 app/renderer/index.html 侧边栏 brand-mark 同源的设计参数
RING_OUTER = 0.275
RING_INNER = 0.210
DOT_RADIUS = 0.068
CARD_MIN = 0.025
CARD_MAX = 0.975
CARD_RADIUS = 0.215
BORDER_MIN = 0.008
BORDER_MAX = 0.992
BORDER_RADIUS = 0.228

INK = (17, 17, 17, 255)
WHITE = (255, 255, 255, 255)
BORDER = (224, 228, 235, 255)


def in_rounded_rect(x, y, lo, hi, r):
    cx = max(lo + r, min(hi - r, x))
    cy = max(lo + r, min(hi - r, y))
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def render(size):
    ss = 4  # 4x4 超采样抗锯齿
    buf = bytearray(size * size * 4)
    inv = 1.0 / (size * ss)
    for py in range(size):
        for px in range(size):
            acc = [0, 0, 0, 0]
            for sy in range(ss):
                for sx in range(ss):
                    x = (px * ss + sx + 0.5) * inv
                    y = (py * ss + sy + 0.5) * inv
                    d = ((x - 0.5) ** 2 + (y - 0.5) ** 2) ** 0.5
                    if d <= DOT_RADIUS or RING_INNER <= d <= RING_OUTER:
                        c = INK
                    elif in_rounded_rect(x, y, CARD_MIN, CARD_MAX, CARD_RADIUS):
                        c = WHITE
                    elif in_rounded_rect(x, y, BORDER_MIN, BORDER_MAX, BORDER_RADIUS):
                        c = BORDER
                    else:
                        c = (0, 0, 0, 0)
                    for i in range(4):
                        acc[i] += c[i]
            n = ss * ss
            o = (py * size + px) * 4
            for i in range(4):
                buf[o + i] = acc[i] // n
    return bytes(buf)


def png_chunk(tag, data):
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)


def make_png(size, rgba):
    raw = b''.join(b'\x00' + rgba[y * size * 4:(y + 1) * size * 4] for y in range(size))
    ihdr = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n' + png_chunk(b'IHDR', ihdr)
            + png_chunk(b'IDAT', zlib.compress(raw, 9)) + png_chunk(b'IEND', b''))


def make_bmp_dib(size, rgba):
    """标准 ICO 内嵌 BMP（BGRA 自下而上 + 1bpp AND 掩码），Windows 资源管理器可解析。"""
    dib = bytearray(struct.pack('<IiiHHIIiiII', 40, size, size * 2, 1, 32, 0,
                                size * size * 4, 0, 0, 0, 0))
    for y in range(size - 1, -1, -1):
        row = rgba[y * size * 4:(y + 1) * size * 4]
        for x in range(size):
            r, g, b, a = row[x * 4:x * 4 + 4]
            dib += bytes((b, g, r, a))
    mask_row = ((size + 31) // 32) * 4
    dib += bytes(mask_row * size)
    return bytes(dib)


def make_ico(rgba_cache):
    """16~128 用 BMP DIB；256 用 PNG 压缩项（仅该尺寸允许 PNG）。"""
    sizes = [16, 24, 32, 48, 64, 128, 256]
    entries = [(s, make_png(s, rgba_cache[s]) if s >= 256 else make_bmp_dib(s, rgba_cache[s]))
               for s in sizes]
    head = struct.pack('<HHH', 0, 1, len(entries))
    offset = 6 + 16 * len(entries)
    dirs = b''
    body = b''
    for size, data in entries:
        b = 0 if size >= 256 else size
        dirs += struct.pack('<BBBBHHII', b, b, 0, 0, 1, 32, len(data), offset)
        body += data
        offset += len(data)
    return head + dirs + body


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    sizes = [16, 24, 32, 48, 64, 128, 256]
    cache = {}
    for s in sizes:
        rgba = render(s)
        cache[s] = rgba
        if s in (64, 256):
            (OUT / f'quiet-tick-{s}.png').write_bytes(make_png(s, rgba))
    (OUT / 'quiet-tick.ico').write_bytes(make_ico(cache))
    print('生成:', ', '.join(str(OUT / f) for f in ['quiet-tick-64.png', 'quiet-tick-256.png', 'quiet-tick.ico']))


if __name__ == '__main__':
    main()
