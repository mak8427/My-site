"""Block Blaster campaign pixel art. Run with Python 3 and Pillow.

All shapes are painted at native resolution. Coordinates include both endpoints.
Only the contact sheet is enlarged, using nearest-neighbor sampling.
"""
from pathlib import Path
from math import sin, cos, pi
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent
INK = '#141013'
NIGHT = '#1b1420'
WHITE = '#fff9df'


def ramp(hexes):
    return tuple('#' + color for color in hexes.split())


# Shadow, low midtone, body, light, glint
gold = ramp('633024 a65222 de8a2c ffcc52 fff2a3')
brass = ramp('41232a 744032 b36a35 e69e48 ffd77b')
steel = ramp('28223c 454061 777b9c b7ccda ecffff')
teal = ramp('072b32 08524e 078774 36d89e a4ffcf')
ice = ramp('102f55 14619c 21a9d8 55edfa e5ffff')
red = ramp('440f28 851932 cc2741 ff5950 ffbc76')
plum = ramp('311545 572787 9351d5 d592ff f7ddff')
skin = ramp('702d32 b6563d e98c59 ffc480 ffe4a9')
oak = ramp('281622 50242a 823d2d ba5b2e f59b49')
blue = ramp('15132d 26204b 39397a 5f72ce a5bbff')


def start(w, h):
    global art, pen
    art = Image.new('RGBA', (w, h))
    pen = ImageDraw.Draw(art)


def box(c, x, y, right, bottom, edge=None):
    pen.rectangle((x, y, right, bottom), c, edge)


def oval(c, x, y, right, bottom, edge=None):
    pen.ellipse((x, y, right, bottom), c, edge)


def line(c, *coords, w=1):
    pen.line(coords, c, width=w)


def poly(c, *coords, edge=None):
    pen.polygon(coords, c, edge)


def dots(c, *coords):
    pen.point(coords, c)


def spark(x, y, c=gold[3], r=2):
    line(c, x-r, y, x+r, y)
    line(c, x, y-r, x, y+r)
    dots(WHITE, x, y)


def outline(im):
    """Add a one-pixel silhouette behind disconnected parts and diagonal edges."""
    alpha = im.getchannel('A')
    rim = Image.new('RGBA', im.size, INK)
    rim.putalpha(alpha.filter(ImageFilter.MaxFilter(3)))
    return Image.alpha_composite(rim, im)


def jewel(x, y, rx, ry, p):
    poly(p[1], x-rx, y, x, y-ry, x+rx, y, x, y+ry)
    poly(p[3], x-rx, y, x, y-ry, x+rx, y, x, y+1)
    poly(p[2], x, y-ry+1, x+rx, y, x, y+ry-1)
    line(p[4], x-rx+1, y, x, y-ry+1)
    dots(WHITE, x-1, y)


def bow(x, y, p):
    for s in (-1, 1):
        poly(p[1], x, y, x+s*6, y-3, x+s*6, y+3, edge=INK)
        line(p[3], x+s*2, y, x+s*5, y-1)
    box(p[2], x-1, y-1, x+1, y+1)
    dots(p[4], x-1, y-1)


def fan(x, y, n=3):
    for i in range(n):
        dx = x + 4*i
        slope = (i-1)*3
        poly('#ffe7af', dx, y+abs(slope), dx+7, y, dx+7-slope, y+10,
             dx-slope, y+12, edge=INK)
        line(WHITE, dx+1, y+abs(slope)+1, dx+6, y+1)
        cx = dx+3-slope//3
        jewel(cx, y+5, 1, 2, red if i != 1 else steel)
        dots(red[2] if i != 1 else NIGHT, dx+2, y+abs(slope)+2)


def die(x, y, p, six=False):
    poly(p[1], x, y+2, x+7, y, x+12, y+2, x+12, y+10, x+5, y+13, x, y+10, edge=INK)
    poly(p[3], x+1, y+2, x+7, y+1, x+11, y+2, x+5, y+4)
    poly(p[2], x+5, y+5, x+11, y+3, x+11, y+9, x+5, y+12)
    line(p[4], x+1, y+3, x+5, y+5, x+11, y+3)
    dots(WHITE, x+6, y+2, x+2, y+5, x+3, y+9, x+6, y+6, x+10, y+9)
    if six:
        dots(WHITE, x+6, y+8, x+6, y+10, x+10, y+5, x+10, y+7)
    else:
        dots(WHITE, x+8, y+7)


def chips(x, y, count, p):
    for i in range(count):
        yy=y-3*i
        box(p[1], x, yy, x+9, yy+3, INK)
        line(p[3], x+1, yy+1, x+8, yy+1)
        dots(WHITE, x+2, yy+1, x+2, yy+2, x+7, yy+1, x+7, yy+2)
    oval(p[2], x, yy-2, x+9, yy+1, INK)
    line(p[4], x+3, yy-1, x+6, yy-1)


def coat(p, trim, wide=0):
    poly(p[0], 5-wide, 45, 6-wide, 38, 17, 31, 31, 31, 41+wide, 38,
         42+wide, 45, edge=INK)
    for s in (-1, 1):
        def at(a):
            return 24+s*a
        poly(p[1], at(18+wide), 44, at(16+wide), 38, at(7), 33, at(10), 44)
        line(p[3], at(17+wide), 40, at(16+wide), 38, at(11), 36)
        poly(p[2], at(2), 45, at(9), 33, at(14), 36, at(10), 39, at(12), 40, edge=INK)
        line(trim, at(3), 44, at(10), 33)
    poly(steel[3], 18, 33, 30, 33, 24, 44)
    line(WHITE, 20, 34, 24, 41, 26, 34)
    dots(INK, 24, 40, 24, 42)


def face(p=skin):
    for x in (9, 33):
        oval(p[2], x, 20, x+5, 27, INK)
        line(p[0], x+2, 22, x+3, 24)
    poly(p[1], 11, 13, 35, 13, 34, 29, 29, 34, 20, 34, 13, 28, edge=INK)
    poly(p[2], 13, 15, 32, 15, 32, 29, 28, 33, 21, 33, 15, 27)
    poly(p[3], 15, 18, 30, 17, 30, 28, 28, 31, 21, 31, 16, 26)
    line(p[4], 23, 23, 22, 26, 24, 26)
    line(p[1], 24, 27, 26, 27)
    line(p[0], 20, 29, 27, 29, 29, 27)
    line(WHITE, 23, 30, 26, 30)


def croupier():
    coat(blue, gold[2])
    face()
    bow(24, 36, red)
    # Swept auburn hair and sideburns
    poly(oak[1], 9, 20, 8, 11, 11, 6, 18, 3, 29, 4, 36, 8, 37, 17, 33, 26, 31, 15,
         18, 14, 16, 21, 14, 19, 13, 25, edge=INK)
    poly(oak[2], 10, 14, 11, 8, 18, 4, 26, 5, 20, 7, 17, 12, 15, 9)
    line(oak[4], 11, 10, 14, 7, 19, 5)
    line(oak[3], 24, 6, 29, 6, 34, 9)
    box(INK, 17, 21, 19, 24)
    line(INK, 16, 20, 20, 19)
    dots(WHITE, 17, 21)
    # Chain, gold bezel and smoked lens
    line(gold[1], 33, 23, 35, 31, 37, 33, 38, 29)
    dots(gold[3], 34, 26, 35, 30, 37, 32, 38, 29)
    oval(gold[2], 23, 16, 34, 27, INK)
    oval(ice[0], 25, 18, 32, 25, gold[4])
    line(ice[2], 26, 22, 29, 19, w=2)
    box(INK, 27, 21, 29, 24)
    dots(WHITE, 27, 21, 30, 20)
    # Green celluloid visor, brass band and pivot
    poly(brass[2], 9, 11, 33, 8, 37, 11, 36, 15, 10, 17, edge=INK)
    line(gold[3], 11, 12, 32, 10)
    poly(teal[1], 12, 14, 29, 12, 36, 13, 40, 16, 36, 18, 18, 18, edge=INK)
    poly(teal[2], 15, 14, 29, 13, 37, 16, 20, 17)
    line(teal[3], 17, 14, 24, 14, 20, 16)
    line(gold[3], 20, 18, 36, 18, 39, 16)
    oval(gold[2], 10, 12, 15, 17, INK)
    dots(WHITE, 12, 13)
    spark(33, 19)
    fan(2, 31)
    oval(skin[1], 10, 40, 16, 45, INK)
    line(skin[3], 12, 41, 15, 42)
    jewel(34, 40, 2, 3, teal)


def high_roller():
    coat(red, gold[3], 2)
    poly(gold[1], 9, 34, 7, 26, 18, 30, 29, 30, 40, 26, 37, 36, 24, 43, edge=INK)
    line(gold[4], 8, 28, 13, 35, 24, 40, 35, 35, 39, 28)
    for x in (11, 29):
        oval(gold[1], x-2, 12, x+8, 32, INK)
        line(gold[3], x, 19, x+1, 29, x+5, 31)
    face()
    for x in (17, 27):
        line(INK, x-1, 20, x+3, 21 if x==17 else 19)
        box(INK, x, 22, x+2, 24)
        dots(ice[3], x, 22)
    poly(oak[1], 16, 27, 20, 28, 23, 26, 25, 27, 28, 26, 32, 27, 33, 25, 32, 29, 27, 30,
         24, 28, 20, 30, 16, 29)
    line(gold[2], 18, 28, 21, 28)
    poly(oak[1], 21, 32, 27, 32, 24, 36)
    # Broad velvet cavalier hat
    poly(red[1], 6, 16, 9, 10, 13, 6, 25, 5, 32, 8, 36, 15, edge=INK)
    poly(red[2], 8, 14, 13, 7, 23, 6, 17, 10, 14, 14)
    line(red[3], 11, 11, 14, 8, 18, 7)
    poly(red[0], 3, 13, 16, 13, 31, 11, 43, 7, 40, 14, 33, 18, 16, 19, 6, 17, edge=INK)
    line(gold[3], 4, 14, 16, 15, 32, 13, 42, 9)
    line(red[2], 6, 16, 16, 17, 32, 16)
    poly('#ffdda1', 26, 13, 29, 7, 35, 2, 44, 2, 39, 4, 43, 5, 36, 7, 38, 8, 32, 9, edge=INK)
    line(WHITE, 29, 10, 34, 5, 40, 3)
    jewel(27, 13, 3, 4, gold)
    jewel(27, 13, 1, 2, red)
    jewel(24, 39, 3, 4, gold)
    jewel(24, 39, 2, 2, red)
    chips(3, 42, 4, red)
    chips(11, 42, 2, blue)
    die(32, 32, red)
    spark(41, 32, red[3])
    spark(6, 30)


def cardsharp():
    coat(teal, gold[3], 1)
    poly(teal[0], 7, 34, 6, 18, 10, 10, 21, 3, 34, 4, 39, 9, 36, 9, 40, 24, 37, 35, 28, 42,
         17, 40, edge=INK)
    poly(teal[1], 8, 28, 8, 17, 13, 10, 23, 4, 34, 5, 29, 7, 35, 10, 38, 21, 32, 16,
         26, 13, 15, 22)
    poly(teal[2], 9, 22, 12, 12, 23, 5, 31, 5, 23, 8, 18, 14, 23, 12, 15, 19)
    line(teal[3], 11, 16, 15, 11, 24, 5)
    poly(INK, 11, 26, 14, 21, 26, 12, 34, 18, 37, 26, 32, 33, 24, 37, 15, 32)
    line(gold[2], 10, 27, 13, 21, 26, 11, 35, 18, 38, 26)
    line(gold[4], 14, 21, 21, 16)
    jewel(26, 11, 2, 3, gold)
    poly(teal[0], 14, 23, 22, 25, 25, 23, 34, 20, 32, 26, 26, 29, 18, 28)
    for x, s in ((16, 1), (33, -1)):
        line(teal[2], x, 22, x+s*6, 24, w=3)
        line(teal[3], x, 22, x+s*5, 24, w=2)
        line(WHITE, x+s*2, 23, x+s*4, 24)
    line(teal[3], 22, 29, 26, 29, 29, 27)
    dots(WHITE, 27, 28)
    poly(teal[1], 10, 31, 26, 36, 38, 29, 36, 36, 22, 44, edge=INK)
    line(teal[3], 15, 33, 26, 37, 36, 32)
    line(gold[2], 19, 40, 23, 42, 34, 36)
    jewel(29, 38, 3, 4, gold)
    jewel(29, 38, 2, 2, teal)
    poly(WHITE, 33, 34, 41, 31, 45, 41, 37, 44, edge=INK)
    line(INK, 37, 40, 37, 35, 38, 35, 41, 39)
    line(INK, 38, 38, 40, 38)
    dots(red[2], 41, 40, 42, 40, 42, 41)
    # Floating brick glyph and cupped glove
    oval(teal[0], 2, 23, 16, 37)
    for x, y in ((3, 30), (10, 30), (6, 26)):
        box(teal[2], x, y, x+5, y+3, teal[4])
    spark(12, 24)
    spark(4, 21, teal[3], 1)
    dots(teal[3], 5, 35, 12, 36, 15, 28, 17, 33)
    poly(steel[1], 3, 36, 9, 39, 15, 37, 17, 40, 13, 45, 7, 43, edge=INK)
    line(steel[3], 4, 37, 9, 40, 15, 38)
    line(gold[3], 8, 43, 14, 44)


def crown(x, y, p=gold):
    poly(p[1], x-8, y-7, x-4, y-4, x, y-9, x+4, y-4, x+8, y-7, x+6, y+1, x-6, y+1, edge=INK)
    poly(p[2], x-6, y-5, x-3, y-3, x, y-7, x+3, y-3, x+6, y-5, x+5, y-1, x-5, y-1)
    line(p[4], x-6, y-5, x-5, y-2, x-1, y-6)
    line(p[3], x-5, y, x+5, y)
    for dx in (-8, 0, 8):
        dots(p[4], x+dx, y-(7 if dx else 9))
    jewel(x, y-3, 2, 2, red)
    dots(ice[3], x-4, y-2, x+4, y-2)


def pit_boss():
    coat(red, gold[3], 4)
    poly(brass[0], 8, 17, 38, 16, 40, 28, 34, 35, 23, 39, 12, 34, 7, 27, edge=INK)
    for x in (6, 36):
        box(brass[2], x, 19, x+5, 28, INK)
        line(gold[3], x+1, 21, x+1, 25)
        dots(gold[4], x+3, 20, x+3, 26)
    box(INK, 11, 18, 36, 26)
    for x, s in ((12, 1), (35, -1)):
        line(red[1], x+2*s, 22, x+7*s, 23, w=4)
        line(gold[2], x+2*s, 22, x+7*s, 23, w=2)
        box(gold[4], min(x+4*s, x+5*s), 22, max(x+4*s, x+5*s), 23)
        line(brass[2], x, 19, x+s*9, 21, w=2)
        line(gold[3], x, 19, x+s*8, 20)
    # Patinated stovepipe, red band and brass lock plate
    poly(steel[0], 8, 4, 36, 2, 34, 15, 12, 16, edge=INK)
    poly(steel[1], 11, 5, 21, 4, 19, 12, 13, 13)
    line(brass[3], 9, 5, 35, 3)
    line(steel[2], 13, 6, 14, 10)
    poly(red[1], 11, 11, 35, 9, 35, 15, 12, 16, edge=INK)
    line(red[3], 12, 12, 34, 10)
    poly(brass[1], 4, 15, 41, 13, 43, 16, 38, 19, 9, 20, 4, 18, edge=INK)
    line(gold[3], 6, 16, 39, 14)
    line(brass[2], 9, 18, 39, 17)
    oval(gold[2], 18, 7, 27, 16, INK)
    oval(gold[3], 19, 8, 26, 15)
    oval(INK, 21, 9, 24, 12)
    box(INK, 22, 12, 23, 14)
    dots(WHITE, 20, 10, 21, 9)
    # Armored collar behind the beard
    poly(steel[1], 7, 30, 39, 30, 36, 41, 24, 45, 11, 41, edge=INK)
    line(steel[3], 10, 33, 13, 39, 24, 43, 34, 39, 37, 33)
    for x in (13, 34):
        box(gold[2], x-1, 36, x+1, 38, INK)
    poly(brass[2], 13, 26, 34, 26, 31, 34, 24, 39, 16, 35, edge=INK)
    for x in range(17, 32, 3):
        line(gold[2], x, 31, x, 36-abs(24-x)//2)
    for x, s in ((23, -1), (24, 1)):
        poly(gold[2], x, 24, x+4*s, 24, x+11*s, 28, x+15*s, 24, x+14*s, 30,
             x+10*s, 32, x+4*s, 30, x, 27, edge=INK)
        line(gold[4], x+s, 25, x+4*s, 25, x+11*s, 29, x+13*s, 28)
    jewel(23, 24, 3, 3, brass)
    oval(steel[2], 18, 34, 29, 45, INK)
    oval(brass[2], 20, 36, 27, 43, gold[4])
    line(INK, 23, 38, 23, 41)
    box(INK, 22, 38, 24, 39)


def queen():
    # Alternating pockets on a gold roulette wheel
    oval(gold[2], 2, 2, 45, 45, INK)
    oval(INK, 4, 4, 43, 43, gold[4])
    for i in range(24):
        a=i*pi/12
        def pos(angle, r):
            return round(23.5+cos(angle)*r), round(23.5+sin(angle)*r)
        poly(red[2] if i%2 else blue[0], *pos(a, 18), *pos(a+.26, 18),
             *pos(a+.26, 13), *pos(a, 13))
        line(gold[2], *pos(a, 18), *pos(a, 13))
        dots(gold[4], *pos(a+.13, 17))
    oval(brass[1], 9, 9, 38, 38, gold[3])
    coat(red, gold[3])
    for x in (10, 30):
        oval(brass[1], x, 13, x+7, 34, INK)
        line(gold[3], x+2, 18, x+2, 31, x+5, 33)
        jewel(x+3, 31, 2, 4, teal)
    poly(brass[1], 14, 14, 33, 14, 32, 28, 26, 34, 21, 34, 15, 28, edge=INK)
    poly(gold[2], 15, 17, 31, 16, 31, 27, 26, 32, 22, 33, 16, 27)
    poly(gold[4], 16, 18, 23, 20, 23, 27, 26, 27, 24, 32, 21, 31, 17, 26)
    line(gold[3], 25, 20, 30, 17, 29, 26)
    for x, s in ((14, 1), (33, -1)):
        poly(INK, x, 19, x+s*8, 22, x+s*7, 26, x+s*3, 25)
        line(teal[2], x+s*3, 22, x+s*6, 24, w=2)
        line(teal[4], x+s*4, 23, x+s*5, 24)
        line(brass[0], x+s*2, 18, x+s*8, 21)
    line(red[1], 21, 28, 26, 28)
    line(red[2], 23, 29, 25, 29)
    poly(gold[2], 11, 7, 18, 11, 24, 2, 29, 11, 36, 7, 32, 17, 24, 20, 15, 17, edge=INK)
    line(gold[4], 13, 9, 18, 13, 24, 4, 29, 12, 34, 10)
    line(brass[0], 15, 14, 23, 17, 32, 14)
    jewel(24, 13, 4, 6, brass)
    jewel(24, 13, 3, 4, teal)
    for x in (16, 31):
        jewel(x, 14, 1, 2, red)
    line(gold[3], 14, 34, 23, 39, 33, 34, w=2)
    jewel(24, 39, 4, 6, gold)
    jewel(24, 39, 3, 4, teal)
    spark(39, 10)
    spark(7, 33)


def mirror():
    coat(plum, ice[2])
    poly(blue[1], 8, 13, 16, 6, 20, 8, 24, 3, 29, 8, 33, 6, 40, 14, 37, 29,
         25, 36, 12, 30, edge=INK)
    for x, s, p in ((23, -1, steel), (24, 1, plum)):
        def at(a):
            return x+s*a
        poly(p[1], x, 14, at(8), 9, at(14), 13, at(12), 25, at(6), 33, at(3), 32, x, 27, edge=INK)
        poly(p[3], x, 15, at(8), 10, at(12), 13, at(9), 22, at(10), 26, at(6), 31, at(3), 29)
        poly(p[2], at(7), 12, at(11), 13, at(9), 23, at(7), 25, at(4), 22)
        line(p[4], at(1), 15, at(7), 11)
        poly(blue[0], at(1), 22, at(3), 18, at(12), 16, at(8), 22, at(4), 23)
        line(ice[3], at(4), 21, at(9), 18)
        dots(WHITE, at(6), 20, at(7), 19)
        line(p[4], at(2), 22, at(3), 25, at(5), 25)
        line(blue[0], at(4), 27, at(7), 27, at(9), 26 if s==-1 else 28)
        line(ice[2], at(12), 28, at(17), 25, at(14), 34, at(6), 38)
    jewel(24, 9, 3, 6, ice)
    bow(24, 37, steel)
    jewel(24, 37, 2, 3, ice)
    for x, y, s in ((3, 16, 1), (11, 4, 1), (42, 8, -1), (45, 24, -1), (4, 33, 1)):
        poly(ice[1], x, y, x+5*s, y+3, x+s, y+10, edge=INK)
        line(ice[4], x+s, y+2, x+3*s, y+3, x+s, y+6)
    line(ice[3], 12, 43, 12, 38, 16, 40, 12, 42)
    line(ice[3], 34, 43, 32, 39, 36, 39, 34, 43, 34, 37)
    spark(7, 11, ice[3])
    spark(39, 21, plum[3])


def rival():
    coat(blue, steel[2], 2)
    face()
    # Pomaded hair, grey temples and angular shades
    poly(steel[0], 11, 25, 8, 15, 10, 10, 6, 7, 17, 8, 14, 4, 25, 6, 34, 3, 33, 7, 40, 6,
         36, 12, 38, 16, 33, 24, 31, 15, 23, 14, 16, 16, 13, 24, edge=INK)
    poly(steel[1], 10, 9, 21, 10, 18, 6, 26, 8, 32, 5, 28, 10, 37, 8, 31, 13, 17, 14)
    line(steel[2], 14, 10, 21, 12, 28, 10)
    line(steel[3], 10, 16, 13, 19, 12, 22)
    line(steel[3], 35, 15, 33, 19)
    for x in (12, 24):
        poly(blue[0], x, 18, x+11, 19, x+9, 25, x+3, 25, x+1, 23, edge=INK)
        line(steel[2], x+2, 19, x+9, 20)
        line(ice[2], x+3, 22, x+6, 20)
        dots(ice[4], x+4, 21)
    line(gold[3], 22, 20, 24, 20)
    poly(INK, 17, 27, 24, 29, 30, 27, 28, 31, 21, 31)
    line(WHITE, 20, 29, 24, 30, 28, 29)
    bow(24, 36, teal)
    box(teal[1], 3, 40, 44, 45, INK)
    line(teal[3], 4, 41, 43, 41)
    for x in (10, 27):
        oval(skin[1], x, 37, x+10, 42, INK)
        line(skin[3], x+2, 39, x+7, 39)
        dots(skin[0], x+4, 41, x+7, 41)
    chips(3, 41, 3, red)
    chips(35, 42, 2, gold)
    poly('#fff1bd', 18, 41, 26, 41, 29, 44, 21, 44, edge=INK)
    dots(red[2], 22, 42, 24, 43)
    spark(32, 19, ice[3], 1)


def star(x, y, outer, inner, count, p=gold):
    vertices = []
    for i in range(count*2):
        a = i*pi/count
        r = outer if i%2==0 else inner
        vertices.append((x+round(r*sin(a)), y-round(r*cos(a))))
    for i, v in enumerate(vertices):
        poly(p[3 if i%2 else 1], x, y, *v, *vertices[i-1])
    line(p[4], *sum(vertices+[vertices[0]], ()))
    line(p[4], x, y-outer, x, y)


def pip(x, y, symbol, c):
    masks = {
        'diamond': ('...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'),
        'heart': ('.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'),
        'club': ('..###..', '..###..', '.#####.', '#######', '#######', '.#.#.#.', '..###..'),
        'spade': ('...#...', '..###..', '.#####.', '#######', '#######', '.#.#.#.', '..###..'),
    }
    for j, row in enumerate(masks[symbol]):
        for i, k in enumerate(row):
            if k=='#':
                dots(c, x+i-3, y+j-3)


def card(royal):
    ground, thread, enamel = (red[0], '#65132d', red) if royal else (blue[0], '#282551', teal)
    # Chamfered edges and a repeating diamond weave
    poly(brass[1], 0, 4, 4, 0, 59, 0, 63, 4, 63, 91, 59, 95, 4, 95, 0, 91, edge=INK)
    pen.rounded_rectangle((1, 1, 62, 94), 4, ground, gold[3])
    for y in range(4, 92):
        for x in range(4, 60):
            if (x+y)%8==0 or (x-y)%8==0:
                dots(thread, x, y)
            elif x%8==4 and y%8==0:
                dots(enamel[1], x, y)
    pen.rounded_rectangle((3, 3, 60, 92), 3, None, brass[2])
    pen.rounded_rectangle((6, 6, 57, 89), 10, None, gold[3])
    for flip_x in (False, True):
        for flip_y in (False, True):
            def scroll(c, *coords):
                line(c, *[(63-v if flip_x else v) if i%2==0 else
                          (95-v if flip_y else v) for i, v in enumerate(coords)])
            scroll(gold[2], 4, 29, 9, 24, 9, 20, 12, 17, 17, 17, 20, 14, 20, 10, 17, 7, 9, 7, 7, 9, 7, 14)
            scroll(gold[4], 5, 22, 10, 17, 15, 17, 17, 15, 17, 10, 15, 8)
            scroll(gold[3], 12, 23, 12, 20, 15, 20, 15, 22, 13, 22)
            scroll(brass[2], 19, 24, 22, 21, 22, 14, 25, 11, 28, 11, 29, 13, 27, 15, 25, 14)
            scroll(gold[4], 21, 4, 24, 7, 29, 7, 31, 9)
            scroll(gold[2], 8, 41, 12, 37, 12, 33, 16, 29, 16, 26, 13, 26, 13, 28)
            scroll(gold[4], 8, 34, 8, 31, 10, 29)
            scroll(gold[2], 4, 45, 7, 42, 10, 45)
            scroll(gold[4], 4, 4, 7, 4, 4, 7, 4, 4)
            scroll(gold[3], 19, 18, 19, 19)
    for x, y, s in ((12, 12, 'spade'), (51, 12, 'heart'), (12, 83, 'diamond'), (51, 83, 'club')):
        pip(x, y, s, gold[4] if s in ('spade', 'club') else red[3])
    for y in (16, 79):
        jewel(32, y, 4, 7, gold)
        jewel(32, y, 2, 4, enamel)
    for r, c in ((21, brass[1]), (20, gold[3]), (19, brass[0]), (18, enamel[1]), (16, gold[2]), (15, ground)):
        oval(c, 32-r, 48-r, 32+r, 48+r)
    for i in range(32):
        a = i*pi/16
        dots(gold[4] if i%2==0 else gold[2], round(32+18*cos(a)), round(48+18*sin(a)))
    if royal:
        for i in range(5):
            for s in (-1, 1):
                line(gold[2], 32+s*(10-i), 55+i*2, 32+s*(15-i), 51+i*2, w=2)
                dots(gold[4], 32+s*(15-i), 51+i*2)
        jewel(32, 51, 13, 16, gold)
        jewel(32, 51, 11, 14, red)
        poly(red[1], 26, 49, 32, 40, 38, 49, 32, 61)
        poly(red[3], 26, 49, 32, 40, 32, 49)
        poly(red[2], 32, 49, 38, 49, 32, 61)
        line(red[4], 23, 49, 41, 49)
        spark(28, 47, WHITE, 2)
        crown(32, 37)
        spark(40, 31)
    else:
        for s in (-1, 1):
            line(gold[3], 32, 23, 32+6*s, 35, 32+14*s, 47, 32+6*s, 59, 32, 73)
            line(teal[3], 32+12*s, 39, 32+14*s, 48, 32+12*s, 56)
        star(32, 48, 19, 7, 8)
        jewel(32, 48, 5, 22, gold)
        jewel(32, 48, 19, 5, gold)
        line(WHITE, 32, 26, 32, 48, 15, 48)
        oval(blue[0], 25, 41, 39, 55, gold[4])
        jewel(32, 48, 5, 6, teal)
        spark(32, 48, teal[4])
    for x in (6, 57):
        jewel(x, 48, 3, 5, gold)
        jewel(x, 48, 2, 3, enamel)
    spark(20, 33, gold[4], 1)
    spark(44, 63, gold[4], 1)


def candle(x, y, h, flicker=False):
    # y is the base of the brass candlestick
    oval(brass[2], x-4, y-2, x+4, y+1, INK)
    box(gold[2], x-1, y-h, x+1, y-2)
    line(gold[4], x-1, y-h, x-1, y-3)
    line(WHITE, x-1, y-h, x+1, y-h, x+1, y-h+2)
    if flicker:
        # Alternate a tall, leaning flame and a short one along the table.
        s = 1 if x % 3 else -1
        top = y-h-9+s*2
        poly('#ff782b', x-2, y-h-4, x-2*s, top, x+2, y-h-4, x, y-h-1)
        line(gold[3], x-s, top+2, x, y-h-2, w=2)
        line(WHITE, x-s, y-h-5, x, y-h-2)
        dots(gold[4], x-3, y-h-6, x+2, top-1)
        return
    poly('#fa6127', x-2, y-h-4, x+1, y-h-9, x+2, y-h-4, x, y-h-1)
    line(gold[3], x, y-h-6, x, y-h-2, w=2)
    line(WHITE, x, y-h-4, x, y-h-2)
    dots(gold[3], x-3, y-h-8, x+3, y-h-6)


def banner(frame=0):
    box(oak[0], 0, 0, 319, 47)
    # Timber, mullioned windows and rows of bottles
    for x in range(0, 320, 10):
        box(oak[1], x, 0, x+8, 42)
        line('#66302a', x+1, 0, x+1, 30)
        line(oak[0], x+5, x%13, x+5, x%13+7)
    for x in (0, 81, 211, 291):
        for y in (6, 17):
            box(oak[0], x, y-7, x+27, y+1)
            for i, p in enumerate((teal, red, brass, teal, ice)):
                xx=x+2+i*5
                box(p[1], xx, y-4, xx+2, y)
                line(p[2], xx+1, y-6, xx+1, y-3)
                dots(p[3], xx, y-3)
            box(oak[2], x, y, x+27, y+2)
            line(oak[3], x, y, x+27, y)
    for x in (35, 254):
        pen.rounded_rectangle((x, 0, x+30, 33), 8, blue[1], INK, 2)
        for k in range(0, 26, 6):
            line(blue[2], x+3+k, 5, x+3+k, 28)
        dots(ice[4], x+6, 10, x+19, 4, x+23, 16, x+11, 21)
        if frame:
            dots(blue[3], x+6, 10, x+23, 16)
            spark(x+19, 4, ice[3], 1)
            spark(x+11, 21, blue[4], 2)
        box(oak[0], x+14, 0, x+16, 31)
        box(oak[0], x, 13, x+30, 15)
    for x in (27, 71, 110, 201, 241, 284):
        box(oak[2], x, 0, x+6, 36, INK)
        line(oak[3], x+2, 1, x+2, 33)
        box(steel[0], x, 4, x+6, 7, INK)
        dots(brass[3], x+2, 5, x+4, 5)
    for x in (16, 78, 118, 201, 239, 303):
        for r, c in ((12, '#632728'), (9, '#913c23'), (6, '#c45b1d')):
            glow = r + frame*(1 if x % 3 else -1) if r == 6 else r
            oval(c, x-glow, 13-glow, x+glow, 13+glow)
        box(oak[0], x-5, 24, x+5, 26)
        candle(x, 23, 7, frame)
    # Wide chamfered oak table with a double welt of brass
    poly(oak[2], 5, 47, 55, 26, 262, 26, 315, 47, edge=INK)
    poly(teal[1], 27, 47, 65, 27, 252, 27, 292, 47, edge=gold[2])
    poly('#11684f', 49, 47, 75, 29, 243, 29, 273, 47, edge=teal[0])
    line(teal[2], 92, 45, 106, 32, 211, 32, 226, 45)
    # Hooded game master
    poly(plum[0], 134, 23, 142, 15, 146, 7, 160, 1, 173, 6, 185, 23, edge=INK)
    poly(plum[1], 143, 18, 148, 8, 160, 2, 172, 7, 175, 15, 161, 7, 151, 14)
    line(plum[2], 146, 12, 150, 7, 160, 3)
    poly(INK, 145, 20, 150, 13, 160, 7, 169, 12, 174, 21)
    line(gold[2], 147, 17, 150, 12, 160, 6, 170, 12, 173, 17)
    jewel(160, 6, 2, 3, red)
    if frame:
        line(gold[0], 152, 14, 158, 15, w=4)
        line(gold[0], 162, 15, 168, 14, w=4)
    line(gold[3+frame], 153, 14, 157, 15, w=2)
    line(gold[3+frame], 163, 15, 167, 14, w=2)
    dots(WHITE, 155, 15, 165, 15)
    for x in (129, 171):
        poly(red[0], x, 21, x+20, 18, x+20, 30, x, 32, edge=INK)
        line(gold[2], x+1, 22, x+19, 19)
        jewel(x+10, 25, 3, 4, gold)
        jewel(x+10, 25, 2, 2, red)
    box(red[1], 148, 18, 172, 31, INK)
    box(red[0], 150, 20, 170, 29, gold[2])
    crown(160, 28)
    for x in (129, 187):
        box(skin[1], x, 20, x+4, 23, INK)
        line(skin[3], x+1, 21, x+3, 21)
    # Polyominoes on the felt
    for x, y, p, offsets in ((141, 34, ice, [(0, 0), (1, 0), (1, 1), (2, 1)]),
                           (158, 34, gold, [(0, 0), (0, 1), (0, 2), (1, 2)]),
                           (170, 36, red, [(0, 0), (1, 0), (2, 0), (1, 1)])):
        for i, j in offsets:
            a, b=x+4*i, y+4*j
            box(p[1], a, b, a+3, b+3, p[0])
            box(p[2], a, b, a+2, b+2)
            line(p[4], a, b, a+2, b)
    for x in (58, 108, 211, 261):
        candle(x, 39, 7 if x in (108, 211) else 5, frame)
    for x, p, n in ((33, red, 4), (43, gold, 2), (117, red, 3), (194, blue, 2), (272, red, 3), (281, gold, 4)):
        chips(x, 43, n, p)
    die(90, 32, red)
    die(217, 32, steel)
    fan(7, 32)
    fan(296, 32)
    # Four adventurers, seen across the table and from behind
    for x, p, hair in ((82, teal, oak), (236, red, gold), (126, blue, steel), (192, plum, red)):
        y=25 if x in (82, 236) else 39
        s=1 if x<160 else -1
        shoulder = y + frame*s
        poly(p[1], x-14, y+11, x-10, shoulder+5, x, shoulder+2, x+10, shoulder+5, x+14, y+11, edge=INK)
        line(p[3], x-10, shoulder+6, x, shoulder+9, x+10, shoulder+6)
        oval(hair[1], x-9, y-11, x+9, y+6, INK)
        oval(hair[2], x-7, y-10, x+6, y+2)
        line(hair[3], x-6, y-5, x-3, y-8, x+2, y-8)
        if y==25:
            poly(skin[2], x+s*3, y-5, x+s*8, y-5, x+s*10, y+1, x+s*8, y+5, x+s*3, y+4, edge=INK)
            line(INK, x+s*6, y-2, x+s*6, y)
            line(skin[3], x+s*8, y, x+s*8, y+1)
        if x==82:  # ranger
            poly(teal[1], 70, 23, 73, 16, 68, 12, 83, 12, 92, 21, edge=INK)
            line(teal[3], 71, 13, 82, 13, 89, 19)
            line(gold[3], 71, 22, 91, 20)
            line(red[3], 73, 19, 66, 9, w=2)
        elif x==236:  # horned dwarf
            poly(steel[1], 226, 21, 230, 14, 239, 12, 245, 17, 246, 23, edge=INK)
            line(steel[3], 229, 19, 232, 15, 237, 14)
            line(gold[3], 226, 21, 245, 22)
            poly(gold[4], 243, 17, 249, 14, 250, 10, 251, 17, 245, 21, edge=INK)
            poly(oak[3], 227, 27, 236, 25, 238, 32, 230, 35, edge=INK)
        elif x==126:  # knight
            line(red[1], 126, 30, 123, 24, 116, 24, 113, 29, w=4)
            line(red[3], 124, 26, 121, 23, 116, 23)
            box(steel[1], 117, 37, 135, 41, INK)
            line(gold[3], 118, 38, 134, 38)
            dots(gold[4], 119, 39, 124, 39, 129, 39, 133, 39)
        else:  # wizard
            poly(plum[1], 178, 36, 185, 32, 191, 22, 202, 20, 198, 25, 201, 32, 206, 36, 196, 38, edge=INK)
            line(plum[3], 185, 33, 192, 23, 197, 22)
            line(gold[3], 185, 32, 199, 32)
            spark(194, 28, gold[3], 1+frame)
    line(INK, 0, 47, 319, 47)
    for x, s in ((0, 1), (319, -1)):
        for y, t in ((0, 1), (47, -1)):
            poly((0, 0, 0, 0), x, y, x+s*3, y, x, y+t*3)


# 24px tiles. The painter names double as public sprite IDs.
def ring(x, y, r, p):
    oval(p[1], x-r, y-r, x+r, y+r)
    oval(p[3], x-r, y-r, x+r, y+r-2)
    oval(p[2], x-r+1, y-r+2, x+r-1, y+r-1)
    oval(p[0], x-r+3, y-r+3, x+r-3, y+r-3, p[4])
    line(p[4], x-r+2, y-3, x-3, y-r+2)


def skill_pivot():
    jewel(11, 12, 10, 10, ice)
    poly(gold[1], 3, 14, 3, 8, 7, 4, 14, 4, 17, 7, 20, 4, 20, 13, 11, 13, 14, 10,
         12, 8, 8, 8, 6, 11, 6, 14, 9, 17, 14, 17, 17, 15, 19, 17, 15, 20, 8, 20, edge=INK)
    line(gold[3], 4, 13, 4, 9, 8, 5, 13, 5, 17, 9, 19, 7, 19, 11, 14, 11, w=2)
    line(gold[4], 4, 10, 8, 5, 13, 5)
    line(gold[2], 6, 16, 9, 18, 14, 18, 17, 16)
    spark(5, 6, WHITE, 1)


def skill_mortar():
    for x, y in ((2, 14), (12, 14), (6, 7)):
        box(teal[1], x, y, x+9, y+6, INK)
        box(teal[2], x+1, y+1, x+8, y+4)
        line(teal[3], x+1, y+4, x+1, y+1, x+8, y+1)
        dots(teal[4], x+2, y+2)
    star(17, 6, 5, 2, 4)
    dots(WHITE, 17, 6, 3, 6)


def skill_chisel():
    poly(steel[1], 2, 19, 11, 8, 16, 12, 5, 22, edge=INK)
    line(steel[3], 4, 19, 12, 10, w=3)
    line(WHITE, 3, 19, 11, 10)
    line(steel[2], 5, 20, 13, 12)
    poly(red[1], 9, 9, 15, 2, 18, 2, 21, 5, 21, 8, 14, 14, edge=INK)
    line(red[3], 11, 9, 17, 3, 19, 5, w=2)
    line(red[2], 13, 10, 18, 5, w=2)
    line(gold[2], 9, 8, 15, 14, w=3)
    line(gold[4], 8, 8, 14, 14)
    spark(6, 5, ice[3])
    dots(gold[3], 10, 19, 13, 18, 11, 21)


def skill_detonate():
    line(gold[2], 13, 9, 14, 4, 17, 4, w=2)
    box(steel[2], 10, 6, 16, 10, INK)
    oval(red[0], 2, 7, 17, 21)
    oval(red[1], 3, 8, 16, 19)
    oval(red[2], 4, 8, 13, 15)
    line(red[4], 4, 13, 7, 10, 9, 10, w=2)
    line(gold[2], 13, 10, 10, 14, 13, 14, 9, 19, w=2)
    line(gold[4], 13, 10, 10, 14, 13, 14, 9, 19)
    spark(18, 5, gold[3], 3)
    dots(red[3], 15, 2, 21, 2, 21, 8, 19, 13)


def skill_exchange():
    for x, y, p in ((3, 2, ice), (12, 9, gold)):
        box(p[1], x, y, x+8, y+12, INK)
        box(p[2], x+1, y+1, x+7, y+11, p[4])
        jewel(x+4, y+6, 2, 3, p)
    poly(gold[3], 13, 3, 17, 3, 17, 1, 21, 5, 17, 8, 17, 6, 13, 6)
    line(gold[4], 13, 3, 17, 3)
    poly(ice[2], 10, 17, 6, 17, 6, 15, 2, 18, 6, 22, 6, 20, 10, 20)
    line(ice[4], 4, 18, 9, 18)


def skill_midas():
    jewel(11, 12, 10, 10, gold)
    jewel(11, 12, 8, 8, red)
    crown(11, 14)
    spark(19, 5, WHITE)
    spark(5, 17, gold[4], 1)


def sup_economy():
    jewel(12, 12, 10, 10, teal)
    ring(12, 12, 8, gold)
    oval(teal[2], 8, 8, 16, 16)
    jewel(12, 12, 3, 4, gold)
    spark(6, 6, teal[4])


def sup_precision():
    jewel(12, 12, 9, 10, ice)
    ring(12, 12, 8, ice)
    for x, y, a, b in ((2, 12, 8, 12), (16, 12, 22, 12), (12, 2, 12, 8), (12, 16, 12, 22)):
        line(ice[2], x, y, a, b, w=3)
        line(WHITE, x, y, a, b)
    jewel(12, 12, 2, 2, gold)


def glass(x, y, r):
    oval(ice[1], x-r, y-r, x+r, y+r)
    oval(ice[2], x-r+1, y-r+1, x+r, y+r-2)
    line(ice[3], x-r+2, y+2, x+2, y-r+2, w=3)
    line(WHITE, x-r+2, y+1, x+1, y-r+2)
    line(ice[4], x+1, y+2, x+3, y)


def sup_reflection():
    line(steel[1], 4, 20, 11, 13, w=5)
    line(steel[3], 3, 20, 10, 13, w=2)
    oval(steel[1], 6, 1, 20, 18)
    oval(steel[3], 7, 1, 20, 17)
    oval(ice[1], 8, 3, 18, 15, steel[4])
    oval(ice[2], 9, 4, 17, 13)
    line(ice[3], 10, 10, 15, 5, w=3)
    line(WHITE, 10, 9, 14, 5)
    line(ice[4], 12, 12, 16, 8)
    jewel(6, 17, 2, 2, plum)
    spark(18, 4, WHITE)


def sup_echo():
    jewel(12, 12, 4, 9, plum)
    for s in (-1, 1):
        for i in (0, 4):
            x=12+s*(6+i)
            line(plum[1], x-2*s, 8-i, x, 11-i, x, 14+i, x-2*s, 16+i, w=2)
            line(plum[3], x-2*s, 7-i, x, 10-i, x, 13+i, x-2*s, 16+i)
            dots(plum[4], x, 10-i)
    spark(12, 10, WHITE, 1)


def sup_gilded_edge():
    jewel(12, 12, 10, 10, blue)
    for x, y in ((2, 13), (12, 13), (7, 7)):
        poly(gold[1], x, y+5, x+2, y, x+8, y, x+10, y+5, x+10, y+6, x, y+6, edge=INK)
        line(gold[3], x+2, y+4, x+3, y+1, x+7, y+1, w=2)
        line(gold[4], x+3, y+1, x+6, y+1)
    spark(17, 6)


def sup_cast_on_cross():
    jewel(12, 12, 10, 10, red)
    poly(red[3], 3, 16, 2, 9, 6, 11, 8, 4, 13, 9, 18, 3, 18, 11, 21, 9, 19, 16, 12, 21)
    line(red[0], 4, 12, 20, 12, w=5)
    line(gold[3], 4, 12, 20, 12, w=3)
    poly(gold[3], 13, 2, 7, 14, 12, 14, 9, 22, 18, 10, 13, 10, 16, 2, edge=red[0])
    line(WHITE, 14, 4, 10, 12, 15, 12, 11, 18)
    line(gold[4], 5, 11, 9, 11)


def gear_lens():
    line(brass[2], 13, 15, 16, 20, 20, 20, 21, 15, 19, 13)
    dots(gold[4], 14, 17, 17, 20, 20, 19, 21, 16)
    box(brass[3], 14, 12, 18, 16, INK)
    ring(10, 10, 8, gold)
    glass(10, 10, 5)
    spark(5, 5)


def gear_gauntlet():
    poly(oak[1], 4, 14, 3, 8, 7, 11, 8, 5, 18, 6, 18, 14, 15, 17, 15, 21, 7, 21, 7, 17)
    for x, y in ((5, 5), (9, 2), (13, 3), (17, 5)):
        box(brass[2], x, y, x+3, 12, INK)
        line(gold[3], x+1, 9, x+1, y+1, x+2, y+1)
        line(brass[0], x+1, y+4, x+2, y+4)
    poly(oak[2], 2, 9, 4, 9, 10, 14, 7, 17, 3, 14, edge=INK)
    line(gold[3], 3, 10, 6, 13)
    box(brass[2], 6, 16, 17, 21, INK)
    line(gold[3], 7, 17, 16, 17)
    jewel(12, 18, 2, 2, red)


def gear_core():
    box(gold[2], 9, 2, 15, 5, brass[0])
    ring(12, 13, 9, brass)
    poly(red[2], 6, 12, 7, 10, 10, 9, 12, 11, 14, 9, 17, 10, 18, 12, 12, 18)
    line(red[4], 7, 12, 9, 10, 12, 12, 15, 10)
    line(red[1], 11, 16, 13, 16, 17, 12)
    spark(10, 12, WHITE, 1)
    dots(gold[4], 4, 13, 20, 13, 12, 20, 12, 6)


def gear_charm():
    line(gold[1], 4, 2, 10, 9, 14, 9, 20, 2, w=2)
    dots(gold[4], 4, 2, 6, 4, 8, 6, 16, 6, 18, 4, 20, 2)
    oval(gold[2], 9, 4, 15, 10, INK)
    oval(teal[0], 5, 7, 19, 21, gold[3])
    for x, y in ((9, 11), (15, 11), (9, 17), (15, 17)):
        oval(teal[2], x-3, y-3, x+3, y+3, teal[0])
        line(teal[3], x-1, y+1, x-1, y-1, x+1, y-1)
        dots(teal[4], x-1, y-1)
    jewel(12, 14, 2, 2, gold)


def token(p):
    oval(p[0], 2, 3, 21, 22)
    oval(p[1], 2, 2, 21, 20)
    oval(p[2], 3, 2, 20, 19)
    for i in range(8):
        a=i*pi/4
        x, y=round(11.5+8*cos(a)), round(11+8*sin(a))
        box(p[4], x-1, y-1, x+1, y+1)
    oval(p[0], 5, 5, 18, 18, p[3])
    oval(p[1], 7, 7, 16, 16)


def chip_transmute():
    token(ice)
    jewel(12, 11, 5, 6, ice)
    spark(12, 11, WHITE)
    spark(6, 5, ice[4], 1)


def chip_regal():
    token(gold)
    oval(red[0], 5, 5, 18, 18, gold[3])
    poly(gold[3], 6, 8, 10, 11, 12, 6, 14, 11, 17, 8, 16, 15, 8, 15)
    line(gold[4], 8, 14, 15, 14)
    jewel(12, 12, 1, 2, red)


def chip_exalt():
    token(steel)
    star(12, 11, 7, 3, 5, gold)
    spark(12, 11, WHITE)
    spark(18, 4)


def chip_chaos():
    token(red)
    line(gold[2], 6, 12, 9, 7, 14, 7, 17, 10, 15, 14, 11, 14, 10, 11, 13, 10, w=2)
    line(gold[4], 7, 10, 10, 7, 15, 8)
    line(red[3], 17, 13, 14, 16, 9, 16, 7, 14)
    dots(WHITE, 12, 11)


def chip_loaded_die():
    poly(plum[1], 3, 5, 11, 2, 21, 5, 21, 18, 10, 22, 3, 18)
    poly(plum[3], 3, 5, 11, 2, 21, 5, 10, 9)
    poly(plum[2], 10, 9, 21, 5, 21, 17, 10, 21)
    line(plum[4], 3, 5, 10, 9, 21, 5)
    line(plum[3], 10, 10, 10, 20)
    for x, y in ((6, 11), (6, 15), (10, 5), (12, 10), (12, 14), (12, 18), (18, 8), (18, 12), (18, 16)):
        box(WHITE, x, y, x+1, y+1)
    spark(19, 4, plum[4])
    spark(3, 19, plum[3], 1)


def target():
    for r, c in ((9, red[1]), (8, red[2]), (6, WHITE), (4, red[2]), (2, WHITE)):
        oval(c, 11-r, 12-r, 11+r, 12+r)
    line(brass[0], 11, 13, 20, 4, w=3)
    line(gold[3], 11, 12, 20, 3)
    poly(gold[2], 16, 8, 16, 5, 20, 1, 20, 4, 22, 4, 19, 8)
    line(gold[4], 16, 5, 19, 2)


def node_objective():
    target()


def node_drill():
    poly(gold[2], 3, 3, 17, 3, 20, 6, 17, 8, 16, 18, 14, 21, 3, 21, 5, 17, 6, 7)
    box('#ffdf97', 6, 5, 15, 17)
    oval(brass[1], 3, 3, 8, 8, INK)
    line(gold[4], 6, 4, 17, 4, 19, 6)
    for y in (8, 11, 14):
        line(brass[2], 8, y, 13-(y%3), y)
    box(brass[3], 2, 16, 14, 21, INK)
    line(gold[4], 4, 17, 12, 17)
    dots(brass[0], 4, 19, 5, 19)
    poly(teal[2], 10, 18, 13, 9, 17, 5, 22, 2, 21, 9, 18, 10, 20, 11, edge=INK)
    line(teal[4], 11, 17, 19, 6)


def node_trial():
    poly(steel[1], 3, 21, 3, 18, 7, 17, 7, 14, 17, 14, 17, 17, 21, 18, 21, 21)
    line(steel[3], 4, 19, 20, 19)
    box(brass[2], 5, 14, 19, 16, INK)
    line(gold[3], 6, 15, 18, 15)
    jewel(12, 7, 5, 6, plum)
    jewel(12, 7, 2, 4, ice)
    spark(5, 9, plum[3])
    spark(19, 5, ice[3], 1)
    dots(teal[3], 8, 17, 12, 17, 16, 17)


def node_forge():
    line(oak[1], 4, 20, 15, 7, w=5)
    line(oak[3], 3, 19, 14, 6, w=2)
    poly(steel[1], 6, 7, 11, 2, 21, 11, 16, 16, edge=INK)
    poly(steel[2], 7, 7, 11, 3, 19, 10, 16, 13)
    line(steel[4], 8, 6, 11, 3, 18, 9)
    line(brass[0], 11, 10, 15, 6, w=4)
    line(gold[3], 11, 10, 15, 6, w=2)
    line(steel[3], 16, 14, 20, 10)
    spark(18, 19)
    spark(5, 10, red[3], 1)
    dots(gold[3], 13, 18, 14, 21, 21, 16, 6, 4)


def node_rival():
    for x, s in ((4, 1), (19, -1)):
        def at(a):
            return x+a*s
        line(brass[2], x, 20, at(5), 15, w=3)
        poly(steel[1], at(3), 14, at(17), 2, at(16), 7, at(6), 17, edge=INK)
        line(steel[4], at(4), 14, at(16), 3)
        line(steel[2], at(6), 15, at(15), 6)
        line(gold[2], at(1), 13, at(7), 19, w=2)
        line(gold[4], at(2), 13, at(7), 18)
        jewel(x, 20, 2, 2, red if s==1 else ice)


def skull(x, y, p):
    oval(p[1], x-7, y-6, x+7, y+5, INK)
    oval(p[3], x-6, y-5, x+6, y+4)
    box(p[2], x-4, y+3, x+4, y+7, INK)
    box(p[3], x-3, y+3, x+3, y+6)
    line(p[4], x-5, y-2, x-3, y-4, x+2, y-4)
    for s in (-1, 1):
        cx=x+3*s
        oval(INK, cx-2, y-1, cx+2, y+2)
        dots(red[3], cx, y+1)
        line(p[0], x+s, y+5, x+s, y+6)
    dots(INK, x, y+2, x-1, y+3, x+1, y+3)


def node_boss():
    skull(12, 14, steel)
    crown(12, 10)


def node_atlas():
    ring(12, 11, 9, brass)
    oval(teal[1], 6, 5, 18, 17)
    oval(None, 9, 5, 15, 17, teal[3])
    line(teal[3], 6, 11, 18, 11)
    line(teal[2], 7, 8, 17, 8)
    line(teal[2], 7, 14, 17, 14)
    poly(gold[3], 5, 18, 10, 9, 19, 4, 14, 13)
    poly(red[3], 5, 18, 10, 9, 14, 13)
    jewel(12, 11, 1, 2, gold)
    spark(19, 5)
    line(brass[2], 7, 21, 17, 21, w=2)


def ui_chip_life():
    token(red)
    oval(gold[2], 5, 5, 18, 18, gold[4])
    oval(red[1], 7, 7, 16, 16)
    pip(12, 12, 'heart', gold[4])


def ui_chip_empty():
    token(steel[:2]+(steel[1], steel[2], steel[2]))
    poly(INK, 12, 2, 9, 10, 13, 11, 9, 19, 14, 14, 16, 10, 12, 8, 15, 2)
    line(steel[2], 11, 4, 8, 10, 12, 11, 9, 17)


def ui_shard():
    poly(teal[1], 4, 20, 5, 10, 15, 2, 20, 3, 18, 15, 9, 22)
    poly(ice[2], 5, 19, 8, 10, 19, 3, 13, 15)
    poly(teal[3], 6, 10, 15, 2, 19, 3, 10, 11, 5, 19)
    poly(ice[1], 9, 21, 13, 15, 19, 5, 17, 15)
    line(WHITE, 5, 18, 7, 10, 15, 3)
    line(ice[3], 6, 20, 13, 15, 17, 15)
    spark(6, 6, teal[4])
    dots(ice[3], 19, 18, 18, 20, 15, 21)


def bolt(x, y, p):
    poly(p[1], x+8, y, x+16, y, x+11, y+8, x+17, y+8, x+3, y+20,
         x+6, y+12, x, y+12)
    poly(p[3], x+8, y, x+15, y, x+9, y+8, x+15, y+8, x+5, y+17,
         x+8, y+10, x+2, y+10)
    line(p[4], x+2, y+10, x+8, y, x+13, y)
    line(p[4], x+8, y+8, x+14, y+8)


def ui_energy():
    bolt(3, 2, gold)


def flame(p):
    poly(p[1], 4, 19, 2, 14, 4, 7, 7, 11, 11, 6, 10, 2, 16, 5, 17, 12, 20, 8,
         21, 15, 17, 20, 12, 22, 8, 21)
    poly(p[2], 4, 15, 5, 11, 8, 14, 13, 7, 12, 4, 15, 7, 15, 15, 19, 12, 18, 17, 13, 21, 7, 19)
    poly(p[3], 7, 17, 8, 14, 10, 16, 13, 10, 16, 17, 13, 20, 10, 20)
    poly(p[4], 10, 18, 12, 14, 14, 18, 12, 20)
    dots(p[3], 6, 5, 18, 3, 18, 5, 3, 10)


def ui_spirit():
    flame(plum)
    dots(INK, 10, 16, 13, 16)


def ui_insight():
    poly(teal[1], 2, 12, 7, 7, 12, 6, 17, 7, 22, 12, 17, 17, 12, 18, 7, 17)
    poly(teal[4], 3, 12, 8, 8, 16, 8, 21, 12, 16, 16, 8, 16)
    oval(teal[2], 7, 7, 17, 17, teal[0])
    jewel(12, 12, 2, 4, (INK,)*5)
    dots(WHITE, 10, 10, 11, 10, 10, 11)
    for x in (6, 12, 18):
        y=2 if x==12 else 4
        line(gold[3], x, y, x+(12-x)//5, y+2)
    jewel(12, 20, 2, 1, gold)


def ui_resolve():
    poly(brass[1], 3, 5, 12, 2, 21, 5, 20, 15, 12, 22, 4, 15)
    poly(gold[3], 4, 5, 12, 2, 20, 5, 19, 14, 12, 20, 5, 14)
    poly(steel[1], 6, 7, 12, 5, 18, 7, 17, 13, 12, 18, 7, 13, edge=brass[0])
    poly(steel[2], 7, 7, 12, 6, 12, 17, 8, 13)
    line(gold[4], 4, 6, 12, 3, 19, 5)
    dots(INK, 5, 6, 19, 6, 6, 14, 18, 14, 12, 19)
    jewel(12, 11, 3, 4, gold)


def ui_focus():
    star(12, 12, 10, 4, 8)
    jewel(12, 12, 4, 6, red)
    spark(12, 12, WHITE)
    dots(gold[3], 3, 8, 21, 16, 8, 21, 16, 3)


def lock(x, y, p):
    oval(None, x+2, y, x+10, y+11, steel[2])
    oval(None, x+3, y+1, x+9, y+10, steel[4])
    box(p[1], x, y+6, x+12, y+15, INK)
    box(p[2], x+1, y+7, x+11, y+13)
    line(p[4], x+1, y+10, x+1, y+7, x+11, y+7)
    oval(INK, x+4, y+8, x+8, y+11)
    line(INK, x+6, y+10, x+6, y+13)


def ui_relic():
    box(red[0], 2, 8, 21, 20, INK)
    poly(red[2], 2, 11, 2, 7, 5, 4, 18, 4, 21, 7, 21, 11, edge=INK)
    line(red[3], 4, 7, 6, 5, 17, 5, 19, 7)
    for x in (4, 17):
        box(brass[2], x, 5, x+2, 18)
        line(gold[3], x, 6, x, 18)
        dots(INK, x+1, 8, x+1, 16)
    box(gold[2], 2, 10, 21, 12, INK)
    box(gold[3], 9, 9, 14, 16, INK)
    line(INK, 11, 11, 11, 14)
    dots(INK, 12, 11, 12, 12)
    spark(17, 5)


def ui_wager():
    skull(9, 9, gold)
    die(9, 9, red)


def ui_hold():
    poly(WHITE, 4, 6, 15, 2, 20, 16, 9, 20)
    pip(12, 9, 'diamond', red[2])
    poly(red[1], 2, 9, 12, 14, 21, 9, 20, 20, 4, 20, edge=INK)
    line(gold[3], 3, 10, 12, 15, 20, 10)
    line(red[3], 5, 18, 18, 18)
    jewel(12, 16, 2, 3, gold)


def ui_redeal():
    fan(3, 7)
    spark(16, 4)
    spark(5, 5, ice[3], 1)
    line(gold[3], 8, 21, 14, 21, 19, 19)


def ui_lock():
    lock(6, 4, steel)


def ui_check():
    poly(gold[1], 2, 13, 5, 9, 9, 13, 18, 3, 22, 6, 9, 21)
    line(gold[3], 4, 12, 9, 17, 20, 5, w=4)
    line(gold[4], 3, 12, 5, 10, 9, 14, 18, 4)
    spark(18, 5, WHITE, 1)


def ui_star():
    star(12, 12, 10, 5, 5)
    jewel(12, 12, 3, 4, gold)
    spark(7, 9, WHITE, 1)


def ui_crown():
    crown(12, 16)
    line(gold[2], 6, 18, 18, 18)
    spark(4, 8)
    spark(19, 7, WHITE, 1)


# Optional wager cards and campaign status badges.
def wager_brittle_fuse():
    line(brass[1], 3, 21, 5, 16, 10, 18, 14, 14, w=4)
    line(gold[3], 2, 20, 5, 15, 10, 17, 14, 13)
    dots(WHITE, 5, 16, 9, 17, 12, 15)
    poly(red[2], 8, 10, 10, 4, 12, 7, 16, 1, 16, 7, 20, 5, 20, 11, 16, 15, 12, 15)
    poly(gold[3], 10, 10, 13, 11, 15, 6, 16, 10, 18, 9, 16, 14, 12, 14)
    spark(14, 12, WHITE)
    dots(gold[3], 5, 8, 7, 4, 20, 16, 18, 18)


def wager_heavy_freight():
    oval(gold[2], 8, 2, 16, 10, brass[0])
    oval(INK, 10, 4, 14, 8)
    poly(steel[1], 2, 12, 8, 15, 6, 16, 10, 18, 10, 9, 14, 9, 14, 18, 18, 16, 16, 15, 22, 12,
         21, 19, 19, 18, 12, 22, 5, 18, 3, 19)
    line(steel[3], 3, 14, 6, 17, 11, 19, 11, 10)
    line(steel[2], 14, 19, 19, 17, 21, 14)
    line(gold[3], 6, 10, 18, 10, w=2)
    dots(WHITE, 10, 4, 11, 3, 11, 10)


def wager_sealed_relics():
    poly(red[1], 2, 7, 12, 2, 21, 7, 21, 16, 12, 21, 2, 16)
    poly(red[2], 2, 7, 12, 2, 21, 7, 12, 13)
    line(gold[3], 3, 7, 12, 12, 20, 7)
    line(gold[3], 12, 12, 12, 20)
    line(gold[2], 6, 5, 17, 10, 17, 18, w=2)
    line(gold[2], 17, 5, 7, 10, 7, 18, w=2)
    oval(gold[2], 8, 9, 16, 17, brass[0])
    oval(INK, 11, 11, 13, 13)
    line(INK, 12, 12, 12, 15)
    spark(6, 5, WHITE, 1)


def wager_narrow_horizon():
    oval(blue[2], 3, 3, 21, 21)
    oval(blue[1], 4, 4, 20, 20)
    oval(gold[2], 7, 7, 17, 17)
    oval(gold[3], 8, 8, 16, 16)
    box(blue[0], 3, 13, 21, 16)
    line(red[3], 2, 12, 22, 12)
    line(gold[4], 7, 12, 17, 12)
    line(ice[2], 7, 15, 16, 15)
    line(ice[3], 10, 17, 14, 17)
    dots(WHITE, 6, 7, 14, 5, 18, 8)


def wager_precision():
    ring(12, 12, 9, red)
    oval(gold[3], 6, 6, 18, 18)
    oval(red[2], 8, 8, 16, 16)
    oval(WHITE, 10, 10, 14, 14)
    for x in (4, 18):
        line(steel[0], x, 6, x, 18, w=3)
        line(steel[3], x, 7, x, 17)
        jewel(x, 12, 2, 3, ice)


def wager_alt_current():
    for x, y, p in ((2, 2, ice), (12, 5, gold)):
        poly(p[2], x+4, y, x+10, y, x+6, y+6, x+10, y+6, x, y+16, x+3, y+9, x, y+9)
        line(p[4], x+1, y+8, x+5, y+1, x+8, y+1)
        line(p[3], x+2, y+13, x+7, y+7)
    dots(WHITE, 5, 19, 8, 21, 15, 2)


def medal(p, rank):
    for x, s in ((3, 1), (20, -1)):
        poly(red[1], x, 2, x+s*6, 2, x+s*10, 10, x+s*5, 12)
        line(red[3], x+2*s, 2, x+7*s, 10)
    ring(12, 14, 8, p)
    oval(p[2], 8, 10, 16, 18)
    if rank == 1:
        line(p[0], 10, 13, 12, 11, 12, 17, 14, 17)
        line(p[4], 13, 12, 13, 16)
    elif rank == 2:
        line(p[0], 10, 12, 14, 12, 14, 14, 10, 16, 14, 16)
    else:
        line(p[0], 10, 12, 14, 12, 14, 16, 10, 16)
        line(p[0], 11, 14, 13, 14)
    spark(6, 10, p[4], 1)


def ui_bronze():
    medal(brass, 3)


def ui_silver():
    medal(steel, 2)


def ui_gold():
    medal(gold, 1)


def ui_play():
    poly(teal[1], 5, 2, 21, 12, 5, 22)
    poly(teal[3], 6, 3, 20, 12, 6, 19)
    poly(teal[2], 8, 8, 18, 12, 8, 17)
    line(teal[4], 6, 17, 6, 3, 18, 11)
    line(gold[3], 4, 3, 4, 20)


def ui_top_hat():
    poly(steel[0], 3, 5, 18, 2, 19, 15, 7, 17)
    poly(steel[1], 5, 6, 12, 5, 12, 13, 8, 14)
    line(steel[3], 4, 5, 17, 2)
    line(steel[2], 6, 6, 8, 12)
    poly(red[2], 6, 13, 18, 10, 19, 14, 7, 17)
    poly(steel[1], 2, 17, 21, 13, 22, 16, 18, 19, 7, 21, 2, 20)
    line(gold[3], 3, 18, 21, 14)
    jewel(13, 13, 3, 4, gold)
    jewel(13, 13, 1, 2, red)
    spark(17, 4)


PORTRAITS = {
    'class_croupier': croupier,
    'class_high_roller': high_roller,
    'class_cardsharp': cardsharp,
    'boss_pit_boss': pit_boss,
    'boss_roulette_queen': queen,
    'boss_mirror_dealer': mirror,
    'rival_portrait': rival,
}
ICONS = (
    (skill_pivot, skill_mortar, skill_chisel, skill_detonate, skill_exchange, skill_midas,
     sup_economy, sup_precision, sup_reflection, sup_echo, sup_gilded_edge),
    (sup_cast_on_cross, gear_lens, gear_gauntlet, gear_core, gear_charm, chip_transmute,
     chip_regal, chip_exalt, chip_chaos, chip_loaded_die, node_objective),
    (node_drill, node_trial, node_forge, node_rival, node_boss, node_atlas,
     ui_chip_life, ui_chip_empty, ui_shard, ui_energy, ui_spirit),
    (ui_insight, ui_resolve, ui_focus, ui_relic, ui_wager, ui_hold, ui_redeal,
     ui_lock, ui_check, ui_star, ui_crown),
    (wager_brittle_fuse, wager_heavy_freight, wager_sealed_relics, wager_narrow_horizon,
     wager_precision, wager_alt_current, ui_bronze, ui_silver, ui_gold, ui_play, ui_top_hat),
)


def icon_sheet(tiles):
    sheet = Image.new('RGBA', (24*len(ICONS[0]), 24*len(ICONS)))
    for row, painters in enumerate(ICONS):
        assert len(painters) == len(ICONS[0])
        for col, paint in enumerate(painters):
            tile = tiles[paint]
            assert tile.getchannel('A').getextrema() == (0, 255), paint.__name__
            sheet.paste(tile, (col*24, row*24))
    return sheet



# Chapter panoramas. Each boss overlooks a different gaming hall.
def wheel(x, y, radius, vault, frame):
    for r, c in ((radius+2, INK), (radius+1, brass[1]), (radius, gold[3]),
                (radius-1, brass[0]), (radius-2, steel[1] if vault else red[2])):
        oval(c, x-r, y-r, x+r, y+r)
    for i in range(24):
        a = i*pi/12
        def pos(angle, r):
            return x+round(r*cos(angle)), y+round(r*sin(angle))
        if vault:
            dots(gold[4] if frame and i % 6 == 2 else steel[3], *pos(a, radius-4))
        else:
            if i%2:
                poly(NIGHT, *pos(a, radius-2), *pos(a+.26, radius-2), x, y)
            line(gold[2], *pos(a, radius-2), x, y)
            dots(WHITE, *pos(a+.13, radius-4))
    r=radius-7
    oval(steel[0] if vault else teal[0], x-r, y-r, x+r, y+r, gold[2])
    for i in range(6):
        a = i*pi/3 + (frame*pi/12 if not vault else 0)
        line(brass[2], x, y, *pos(a, r-1), w=3)
        line(gold[3], x, y, *pos(a, r-1))
    oval(brass[1], x-5, y-5, x+5, y+5, gold[4])
    if vault:
        oval(INK, x-2, y-3, x+2, y+1)
        box(INK, x-1, y, x+1, y+3)
        if frame:
            spark(x+5, y-3, gold[4])
    else:
        jewel(x, y, 3, 4, red)
        if frame:
            # The ball advances two pockets with a trailing flash.
            line(gold[4], x+12, y-12, x+15, y-8)
            oval(WHITE, x+14, y-9, x+17, y-6, steel[3])
            spark(x+16, y-8, WHITE, 2)
        else:
            oval(WHITE, x+8, y-16, x+11, y-13, steel[3])


def drape(x, p):
    poly(p[0], x-18, 0, x+18, 0, x+11, 15, x+5, 23, x+14, 41, x-14, 41, x-5, 23)
    for side in (-1, 1):
        for j in (5, 12):
            poly(p[1], x+side*j, 0, x+side*(j+4), 0, x+side*3, 23,
                 x+side*(j-2), 40, x+side*(j-5), 41, x+side, 23)
            line(p[2], x+side*j, 0, x+side*2, 22, x+side*(j-3), 39)
    box(brass[1], x-6, 21, x+6, 25, INK)
    line(gold[3], x-5, 22, x+5, 22)
    jewel(x, 23, 3, 4, gold)
    jewel(x, 23, 1, 2, p)


def mirror_window(x, frame):
    poly(plum[1], x-17, 37, x-17, 9, x, -4, x+17, 9, x+17, 37, edge=INK)
    poly(blue[1], x-14, 36, x-14, 11, x, 0, x+14, 11, x+14, 36, edge=steel[3])
    poly(blue[2], x-12, 32, x-12, 13, x, 3, x+9, 11)
    line(ice[2], x-12, 22+frame*3, x+3+frame*2, 7+frame)
    line(steel[3], x-12, 28+frame*3, x+7+frame*2, 9+frame)
    line(blue[3], x+2, 34, x+12, 24, w=3)
    for d in (-17, 17):
        jewel(x+d, 18, 3, 6, ice)
    jewel(x, 4, 3, 5, plum)
    spark(x-7+frame*9, 18-frame*5, ice[4])


def chapter_header(index, boss, relic, frame=0):
    velvet=(red, teal, plum)[index]
    metal=(brass, gold, steel)[index]
    box(velvet[0], 0, 0, 319, 47)
    for y in range(0, 39, 7):
        for x in range(-9 if y%2 else 0, 320, 18):
            box(blue[0] if index==2 else oak[0], x, y, x+16, y+5)
            line(velvet[1], x+1, y, x+15, y)
    for x in (4, 102, 218, 316):
        drape(x, velvet)
    for x in (53, 267):
        if index==2:
            mirror_window(x, frame)
        else:
            wheel(x, 21, 21, index==0, frame)
            spark(x-14, 7, gold[3], 2-frame)
    for x in (124, 196):
        box(metal[1], x-7, 0, x+7, 39, INK)
        box(metal[2], x-4, 0, x+2, 38)
        line(metal[3], x-3, 0, x-3, 37)
        for y in (2, 30):
            box(metal[1], x-9, y, x+9, y+6, INK)
            line(metal[3], x-8, y+1, x+8, y+1)
            jewel(x, y+3, 3, 4, velvet)
        pip(x, 18, ('spade', 'heart', 'diamond')[index], NIGHT)
    for r in (26, 23, 20):
        oval(velvet[1], 160-r, 23-r, 160+r, 23+r, metal[2])
    art.alpha_composite(boss, (136, -1))
    if frame:
        if index == 0:
            for x in (152, 166):
                line(WHITE, x-1, 21, x+1, 21)
            spark(156, 8, gold[4])
        elif index == 1:
            spark(159, 10, teal[4])
        else:
            spark(160, 6, ice[4])
            spark(179, 10, plum[4], 1)
    # Foreground playing surface and the chapter's stakes
    poly(velvet[0], 0, 36, 90, 36, 124, 40, 196, 40, 230, 36, 319, 36, 319, 47, 0, 47)
    line(metal[3], 0, 36, 90, 36, 124, 40, 196, 40, 230, 36, 319, 36)
    line(metal[1], 0, 38, 90, 38, 124, 42, 196, 42, 230, 38, 319, 38)
    for x in (25, 81, 239, 295):
        if index==2:
            for dx, dy in ((-5, 7), (4, 5), (0, 0)):
                jewel(x+dx, 25+dy, 4, 10, ice if dx else plum)
                line(WHITE, x+dx-2, 25+dy, x+dx, 19+dy)
            spark(x+4-frame*8, 17+frame*9, ice[3])
        else:
            candle(x, 38, 11, frame)
            candle(x-7, 40, 5, frame)
    for x in (10, 93, 207, 301):
        if index==0:
            for dx, n in ((0, 3), (8, 5), (5, 2)):
                chips(x+dx, 41+dx%3, n, gold)
            spark(x+9-frame*6, 27+frame*5)
        elif index==1:
            chips(x, 40, 4, red)
            chips(x+8, 43, 3, steel)
            spark(x+5+frame*7, 29+frame*4)
        else:
            for a, b in ((1, 9), (10, 22), (3, 34)):
                poly(ice[2], x+a, b, x+a+6, b+2, x+a+1, b+9, edge=blue[0])
                line(ice[4], x+a+1, b+1+frame*2, x+a+4, b+2+frame, x+a+2, b+5+frame)
                if frame:
                    spark(x+a+2, b+4, ice[3], 1)
    if index==0:
        for x in (126, 148, 170):
            art.alpha_composite(relic, (x, 26))
    elif index==1:
        for i in range(12):
            x=124+i*6
            box(red[2] if i%2 else NIGHT, x, 41, x+5, 46, brass[3])
            dots(gold[4], x+2, 43)
        die(112, 33, red)
        die(194, 33, red)
    else:
        for x in range(132, 190, 14):
            jewel(x, 42, 5, 4, ice)
            spark(x, 42, WHITE, 1+frame)
    for x in (0, 319):
        for y in (0, 47):
            dots((0, 0, 0, 0), x, y, abs(x-1), y, x, abs(y-1))


CHAPTERS = ('pit_boss', 'roulette_queen', 'mirror_dealer')


def banner_strip(first, paint, *args):
    start(*first.size)
    paint(*args, frame=1)
    strip = Image.new('RGBA', (2*first.width, first.height))
    strip.paste(first, (0, 0))
    strip.paste(art, (first.width, 0))
    return strip


def sparkle_strip():
    start(64, 16)
    for frame, radius in enumerate((2, 5, 7, 4)):
        x, y = 16*frame+7, 7
        if frame in (1, 2):
            jewel(x, y, 2, 3, gold)
        if frame == 2:
            for dx in (-3, 3):
                dots(gold[3], x+dx, y-3, x+dx, y+3)
        spark(x, y, gold[4] if frame in (1, 2) else gold[3], radius)
        if frame == 2:
            spark(x, y, WHITE, 3)
    return art


def contact_sheet(images):
    proof = Image.new('RGBA', (384, 482), '#231e30')

    def place(sprite, x, y):
        proof.alpha_composite(sprite, (x, y))

    place(images['tavern_table_header'], 32, 8)
    for i, name in enumerate(PORTRAITS):
        place(images[name], 12+52*i, 62)
    for i, name in enumerate(('card_back_tarot', 'card_back_unique')):
        place(images[name], 10, 114+i*98)
    sheet = images['icons_24']
    for row in range(len(ICONS)):
        for col in range(len(ICONS[0])):
            x, y = col*24, row*24
            place(sheet.crop((x, y, x+24, y+24)), 83+col*27, 124+row*36)
    for i, name in enumerate(CHAPTERS):
        place(images[name+'_banner'], 32, 316+i*55)
    return proof.resize((proof.width*3, proof.height*3), Image.Resampling.NEAREST)


def main():
    images = {}
    for name, paint in PORTRAITS.items():
        start(48, 48)
        paint()
        images[name] = outline(art)
    for royal, kind in enumerate(('tarot', 'unique')):
        start(64, 96)
        card(royal)
        images['card_back_'+kind] = art
    start(320, 48)
    banner()
    images['tavern_table_header'] = art
    tiles = {}
    for row in ICONS:
        for paint in row:
            start(24, 24)
            paint()
            tiles[paint] = outline(art)
    images['icons_24'] = icon_sheet(tiles)
    for i, name in enumerate(CHAPTERS):
        start(320, 48)
        chapter_header(i, images['boss_'+name], tiles[ui_relic])
        images[name+'_banner'] = art
    images['contact_sheet'] = contact_sheet(images)
    images['tavern_table_header_anim'] = banner_strip(images['tavern_table_header'], banner)
    for i, name in enumerate(CHAPTERS):
        images[name+'_banner_anim'] = banner_strip(
            images[name+'_banner'], chapter_header, i, images['boss_'+name], tiles[ui_relic])
    images['fx_sparkle_16'] = sparkle_strip()
    for name, im in images.items():
        path = ROOT / (name+'.png')
        im.save(path, optimize=True)
        print(f'{path.name:28} {im.width:4} x {im.height:<4} {path.stat().st_size:6} bytes')


if __name__ == '__main__':
    main()

