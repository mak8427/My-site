"""Hand-drawn campaign portraits and chambers. Run with Python 3 and Pillow.

All art is drawn on the game pixel grid. The static files are always the
first frames. The original sprite generator and atlas are independent.
"""
from pathlib import Path
from math import cos, sin, pi
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent
FRIENDS = 'isa cawa ari dada stefano ico ferdi maty'.split()


def ramp(colors):
    return ['#'+c for c in colors.split()]


ink, black, white, wine, lip = ramp('110d1b 201324 fff9e7 581f35 b53e53')
gold = ramp('713022 bc5520 f09324 ffcd3c fff595')
silver = ramp('26243c 454366 777c9a b0c4d2 e6ffff')
cyan = ramp('073258 08669b 0cafdb 48faff eaffff')
blue = ramp('091b47 103f95 107cff 44dfff dcffff')
pink = ramp('4b1241 9a1951 f22673 ff64b0 ffd6dd')
jade = ramp('06262b 06433d 027357 17b582 84f5b0')
mint = ramp('063039 026365 0db8a1 48ffca daffea')
rose = ramp('4d1c35 892f4d bf536a eb8991 ffc4ae')
plum = ramp('300f2f 641745 9b2161 da4483 ff9db2')
fire = ramp('5c0e2e bd1631 fc4622 ff9824 ffeb66')
violet = ramp('301649 63288d a54cde de8dff ffe0ff')
coal = ramp('191728 26253a 3a384b 56576a 9397a0')
ivory = ramp('53404a 9f7360 d5ae84 ffe4b1 fff9df')
cream = ramp('442942 79617b b09bb5 e2dada fff9eb')
dark = ramp('1c1323 2b1c2a 472735 673b40 9c5751')
brown = ramp('291723 46222a 6e3631 9b5039 d5814e')
nut = ramp('391e24 612e29 8c4631 b8673f f39c5c')
oak = ramp('261321 43202b 713235 a85231 dc8845')
HAIR = [dark, brown, nut, nut, dark, brown, dark, dark]
SKIN = [
    ramp('983a54 d86777 f39a9c ffccba ffeadd'),  # Isa, rose
    ramp('873939 bc5747 e58763 f9ae83 ffd99e'),  # Cawa, warm peach
    ramp('9e4148 d46b60 f69b7d ffc89c ffe2b5'),  # Ari, apricot
    ramp('86404b bb605e e78f80 f6b59e ffdac1'),  # Dada, cool pink
    ramp('74343a ab4a40 cf704e eb9567 ffc88d'),  # Stefano, copper
    ramp('632d38 93423b b66049 dc8b5e ffc88c'),  # Ico, bronze
    ramp('8e423a b96146 e78a58 ffb77b ffdb9a'),  # Ferdi, honey
    ramp('82343e b74a45 df7660 f9a180 ffd4a1'),  # Maty, coral
]
ACCENT = [gold, cyan, mint, blue, gold, fire, pink, cyan]


def canvas(size=(64, 64), color=None):
    global art, pen
    art = Image.new('RGBA', size, color)
    pen = ImageDraw.Draw(art)
    return art


def line(c, *xy, w=1):
    pen.line(xy, c, width=w)


def poly(c, *xy, edge=None):
    pen.polygon(xy, c, edge)


def box(c, x, y, r, b, edge=None):
    pen.rectangle((x, y, r, b), c, edge)


def oval(c, x, y, r, b, edge=None):
    pen.ellipse((x, y, r, b), c, edge)


def dot(c, *xy):
    pen.point(xy, c)


def rim(src, color=ink):
    layer = Image.new('RGBA', src.size, color)
    layer.putalpha(src.getchannel('A').filter(ImageFilter.MaxFilter(3)))
    return Image.alpha_composite(layer, src)


def spark(x, y, p, r=2):
    if r >= 3:
        poly(p[2], x-r,y, x-1,y-1, x,y-r-1, x+1,y-1, x+r,y, x+1,y+1, x,y+r+1, x-1,y+1)
    line(p[3], x-r+1,y, x+r-1,y)
    line(p[3], x,y-r, x,y+r)
    dot(p[4], x,y)
    if r >= 3:
        line(white, x,y-1, x,y+1)


def gem(x, y, r, p):
    poly(p[1], x-r,y, x,y-r-1, x+r,y, x,y+r+1, edge=ink)
    poly(p[3], x-r+1,y, x,y-r, x+r-1,y, x,y+r)
    poly(p[2], x,y, x+r-1,y, x,y+r)
    line(p[4], x-r+1,y, x,y-r)


def hair_back(i):
    h = HAIR[i]
    if i == 0:
        poly(h[0], 10,53, 12,20, 19,11, 47,15, 51,36, 57,55, 48,61, 14,61)
        for x,y,r in [(15,21,6),(13,29,6),(10,37,6),(13,43,7),(9,52,5),
                      (18,52,8),(48,26,6),(49,34,6),(52,41,6),(49,51,8),(56,55,4)]:
            oval(h[1],x-r,y-r,x+r,y+r,h[0])
            line(h[2],x-r+1,y,x-r+2,y-3,x,y-4,x+2,y-3,w=2)
            line(h[0],x+2,y-1,x+2,y+2,x,y+3,x-3,y+2)
    if i in (1,2):
        end = 57 if i == 1 else 51
        poly(h[0],10,end-5, 13,19,19,10,40,9,50,17,54,end-7,50,end-1,43,end,40,end-4,21,end,15,end-2)
        for x,z in [(13,-2),(17,0),(46,2),(50,1)]:
            poly(h[1],x,19, x+3,23,x+z+3,end-7, x+z,end-3,x+z-2,end-9)
            line(h[2], x,23,x+z,end-12,x+z-1,end-7,x+z+1,end-5)
            line(h[3],x+z,end-11,x+z,end-8)
    if i == 7:
        oval(h[0],37,4,55,22,ink)
        oval(h[1],39,4,54,17)
        line(h[2],42,8,45,6,50,6,52,9,w=2)
        line(h[3],46,5,49,5)
        line(pink[2],47,12,51,15,51,19,w=2)
        line(gold[3],49,13,51,16)
    oval(h[0],13,7,50,40,ink)
    if i == 3:
        poly(jade[0],6,44,10,35,11,19,17,10,28,4,38,4,48,9,53,18,55,35,59,42,49,52,17,52)
        poly(ink,12,38,17,16,32,8,47,14,52,37,45,46,19,46)


def torso(i):
    s = SKIN[i]
    p = [plum,rose,oak,jade,coal,ivory,cream,coal][i]
    a = [gold,gold,gold,silver,gold,gold,cyan,pink][i]
    left = [8,7,8,3,5,2,6,8][i]
    right = 63-left
    poly(p[0], left,64,left+1,55,left+5,49,22,44,42,44,right-4,49,right,55,right,64,edge=ink)
    poly(p[2],left+1,64,left+2,55,left+6,49,23,45,41,45,right-4,50,right-1,56,right-1,64)
    poly(p[1],left+7,64,18,52,27,51,32,56,41,49,49,52,54,64)
    poly(p[3],left+2,57,left+5,51,20,47,18,52,left+4,55)
    poly(p[0],14,64,19,55,18,64)
    poly(p[0],50,64,46,55,47,64)
    box(s[1],26,38,38,48,ink)
    poly(s[2],27,43,37,43,37,46,41,47,33,54,24,46)
    line(s[3],29,48,32,50,36,48)
    if i == 0:
        for x,d in [(24,-1),(40,1)]:
            poly(s[2],x,45,x+d*6,46,x+d*12,50,x+d*13,57,x+d*5,59)
            poly(s[3],x+d*3,46,x+d*7,47,x+d*10,50,x+d*4,51)
            poly(p[2],x,44,x+d*6,57,x+d*10,61,32,66,32,55,edge=p[0])
            line(p[3], x,46,x+d*5,58,w=2)
            line(a[2],x,46,32,55)
            for k in range(3):
                dot(p[4],x+d*(k+1),49+3*k,x+d*(7-k),60+k)
        line(plum[0],25,45,39,45,w=2)
        gem(32,46,2,gold)
        gem(32,56,4,gold)
        gem(32,56,2,pink)
        spark(23,54,pink)
    elif i in (1,2,3):
        for x,d in [(25,-1),(39,1)]:
            poly(p[1],x,43,x+d*10,44,x+d*14,50,x+d*7,51,32,64,32,54,edge=ink)
            poly(p[3],x,44,x+d*9,45,x+d*11,48,x+d*4,49,32,58,32,53)
            line(p[4],x+d*2,45,x+d*7,46)
            line(a[1],x+d*12,50,x+d*6,51,32,63,w=2)
            line(a[3],x+d*12,49,x+d*6,50,32,62)
            if i == 3:
                poly(silver[1],x+d*6,43,x+d*10,50,32,60,32,52,edge=ink)
                line(silver[3],x+d*5,44,x+d*6,48,32,56,w=2)
                line(silver[4],x+d*5,45,x+d*6,47)
                gem(x+d*10,50,5,silver)
                gem(x+d*10,50,2,blue)
            if i == 2:
                line(oak[0],x+d*9,49,x+d*1,64,w=5)
                line(oak[3],x+d*9,49,x+d*1,64,w=3)
                box(gold[2],x+d*5-2,54,x+d*5+2,58,ink)
                box(oak[1],x+d*5-1,55,x+d*5+1,56)
        gem(32,56,4,a)
        gem(32,56,2,cyan if i != 2 else mint)
    elif i == 5:
        for x,d in [(25,-1),(39,1)]:
            poly(ivory[4],x,45,x+d*15,46,x+d*21,51,x+d*17,56,x+d*8,54,32,61,32,54)
            line(gold[1],x+d*10,46,x+d*6,53,32,61,w=4)
            line(gold[3],x+d*10,46,x+d*6,52,32,60,w=2)
            line(ivory[1],x,45,x+d*2,48,32,54,w=4)
            line(ivory[4],x,45,x+d*1,47,32,52,w=2)
        gem(32,59,4,fire)
    else:
        for x,d in [(24,-1),(40,1)]:
            trim = pink if i==6 and d==1 else a
            poly(p[0],x,41,x+d*10,41,x+d*15,47,x+d*10,54,32,61,32,53,edge=ink)
            poly(p[2],x+d*2,42,x+d*10,43,x+d*12,47,x+d*8,51,32,58,32,55,x+d*7,47)
            line(p[3],x+d*3,42,x+d*10,44,x+d*11,46,w=2)
            line(trim[2],x+d*11,49,x+d*7,52,32,59)
            line(trim[3],x+d*10,49,x+d*7,51,x,54)
            box(ink,x-1,54,x+1,56)
            line(cream[3],x,55,x-d,62)
            line(gold[3],x-d,61,x-d,63)
        gem(32,59,3,gold if i != 6 else violet)


def eyes(i, x, y, d, f):
    # x is the pupil. d points out toward the temple.
    h = HAIR[i]
    female = i in (0,1,2,7)
    if i == 0 and d == 1 and f:
        line(ink,x-4,y+1,x,y-1,x+3,y,x+5,y-2,w=2)
        return
    if (i == 5 and not f) or (i == 6 and d == 1 and f) or (i == 7 and d == -1 and f):
        line(ink,x-4,y,x-1,y-2,x+2,y-2,x+4,y,w=2)
        dot(SKIN[i][1],x-2,y+1,x-1,y+1)
        return
    height = [2,3,2,1,1,1,2,3][i]
    iris = [('#30576a','#6ebbc0'),('#562833','#b36a3c'),('#3c4642','#8bad67'),
            (blue[1],blue[3]),('#562332','#aa5530'),('#502530','#993e26'),('#4e2230','#9c5235'),('#56222c','#b15a30')][i]
    poly(white,x-4,y,x-2,y-2,x+2,y-2,x+4,y,x+2,y+height,x-2,y+height)
    oval(ink,x-2,y-3,x+2,y+height)
    box(iris[0],x-1,y-1,x+1,y+height-1)
    line(ink,x,y-2,x,y+1,w=2)
    line(iris[1],x-1,y+height-1,x+1,y+height-1)
    dot(white,x-1,y-1,x,y-1,x-1,y)
    if i in (0, 7):
        line(ink,x+d*2,y-2,x+d*6,y-4)
    if female:
        dot(white,x+1,y+1)
    line(ink,x-d*4,y-1,x-d*2,y-3,x+d*2,y-3,x+d*4,y-2)
    if female:
        line(ink,x-d*2,y-2,x+d*3,y-2,x+d*5,y-4)
        line(ink,x+d*3,y-1,x+d*5,y-2)
    if i == 3:
        line(cyan[3],x-2,y,x+2,y)
        dot(white,x,y-1,x,y,x,y+1)


def face(i, f):
    s, h = SKIN[i], HAIR[i]
    cx = [33,33,33,32,33,32,31,31][i]
    width = [16,15,16,15,15,17,16,15][i]
    chin = [43,45,42,46,46,44,45,42][i]
    jaw = [7,4,7,8,5,10,7,4][i]
    l, r = 32-width, 32+width
    for x,d in [(l,-1),(r,1)]:
        oval(s[2],x-4,26,x+4,34,ink)
        line(s[0],x+d*2,31,x+d*2,29,x,29,x,32)
        if i in (0,1,2,7):
            gem(x+d,35,2,gold if i != 2 else pink)
    poly(s[1],l,19,23,10,40,10,r,19,r,33,r-2,37,cx+jaw,chin-1,cx+3,chin,cx-3,chin,cx-jaw,chin-1,l+2,37,l,32,edge=ink)
    poly(s[2],l+1,20,27,12,44,15,r-1,23,r-1,33,r-3,37,cx+5,chin-2,cx-3,chin-1,l+4,37,l+2,32)
    poly(s[3],l+4,20,28,14,43,17,r-2,25,r-2,33,r-5,37,cx+4,chin-2,cx-3,chin-2,l+6,37,l+4,33)
    for d in (-1,1):
        x = cx + d*(8 if i in (2,5) else 7)
        y = 28 + (i == 6)
        line(s[2],x-4,y+4,x+3,y+4,w=2)
        if i in (0,1,2,7):
            dot('#ee7169',x+d*2,y+4,x+d*4,y+4,x+d,y+5,x+d*3,y+5)
        rise = (2 if i in (4,6) else 1 if i in (3,5) else 0) + (1 if i in (0,7) and d==1 else 0)
        line(h[0],x-d*4,y-6+rise,x+d,y-7,x+d*4,y-6,w=2)
        if i in (4,5,7):
            line(h[1],x-d*3,y-7+rise,x+d,y-8,x+d*3,y-7)
        eyes(i,x,y,d,f)
    line(s[2],cx,30,cx-1,33,cx+1,33)
    dot(s[1],cx,33,cx+1,33)
    dot(s[4],cx,31,cx+1,31)
    if i in (1,3):
        frame = ink if i == 1 else '#674047'
        for x in (cx-7,cx+7):
            line(frame,x-6,24,x+6,24,x+5,31,x+3,33,x-4,33,x-6,31,x-6,24)
            if i == 1:
                line(frame,x-6,23,x+5,23,x+6,25,w=2)
                line(frame,x-7,25,x-6,30)
                line(frame,x+5,25,x+5,30)
                line('#735058',x-4,23,x,23)
            else:
                line(silver[3],x-5,24,x+3,24)
                line(silver[3],x-4,33,x+2,33)
            line(cyan[4],x-5,27,x-3,25)
        line(frame,cx-1,26,cx+1,26,w=1+(i==1))
        line(frame,l-2,25,cx-13,25)
        line(frame,cx+13,25,r+2,25)
        if f:
            spark(cx+11,25,cyan if i==1 else blue,3)
    if i == 6:
        dot(s[1],19,33,22,32,24,34,35,32,38,34,40,32)
    smile(i)


# Hand-pixelled expressions. The mouth corners, tooth line, reflected
# light and lower lip are individually placed for each face.
MOUTHS = [
    (25, 34, """
..............bb.
bo.........broo..
.roorrrrrroo*o...
..oo********or...
...ro******or....
....rooooor......
......r++r......."""),
    (27, 35, """
.............b
bo.........bo.
.roooooooooo..
..o*******o...
...ro***or....
.....rrr......"""),
    (25, 34, """
...............b
bo...........bo.
..oooooooooooo..
...ot******to...
.....roooor.....
.......rr......."""),
    (26, 36, """
............b.
ob.........bo.
.roooooooooo..
....bbbbb....."""),
    (26, 36, """
.............b
b...........o.
.ob.......oo..
..oooooooo....
....bbbb......"""),
    (24, 34, """
...............b
b.............o.
.ob........boo..
..oo*******o....
....ooooooo.....
......bbb......."""),
    (22, 35, """
...............ob.
bo..........boo...
.oooooooooooto....
..ot*******oo.....
....ooooooo.......
......bbb........."""),
    (25, 35, """
...........b.
.bo.......ro.
..rooooooor..
....r++r....."""),
]


def smile(i):
    x,y,shape = MOUTHS[i]
    colors = dict(o=wine, b=SKIN[i][1], r=lip, t='#f4bfaa')
    colors.update({'*':white, '+':'#ff8686'})
    for v,row in enumerate(shape.strip().splitlines()):
        for u,ch in enumerate(row):
            if ch != '.':
                dot(colors[ch],x+u,y+v)


def locks(i, f):
    h = HAIR[i]
    if i == 0:
        poly(h[1],11,29,9,20,14,12,20,7,30,4,40,6,48,10,52,19,51,27,45,20,39,14,35,13,28,18,21,20,18,26,17,35,13,38,edge=ink)
        for x,y in [(15,19),(20,13),(27,9),(33,8),(41,10),(47,15),(15,26),(14,37),(18,43),(16,51)]:
            oval(h[1],x-5,y-4,x+4,y+4,h[0])
            line(h[2],x-4,y,x-2,y-3,x+1,y-3,x+3,y-1,w=2)
            line(h[3],x-3,y-2,x-1,y-3)
            line(h[0],x-2,y+2,x+1,y+2,x+2,y)
        line(h[0],15,28,18,31,18,34,14,38,15,41,20,43,21,48,18,51,w=2)
        line(h[3],13,36,13,40,16,42)
        line(h[2],36,12,30,16,23,18,20,22)
        line(h[0],38,12,42,13,47,19,47,23,45,25)
        gem(16,18,2,gold)
    elif i in (1,2):
        poly(h[1],12,28,12,17,17,10,25,6,36,5,45,9,51,17,51,28,47,32,45,20,37,14,30,14,23,19,19,24,16,34,edge=ink)
        if i == 1:
            line(nut[4],14,34,14,42,12,48)
            line(nut[4],50,34,51,43,50,48)
            for n in range(3):
                line(h[2],14+n*2,25-n,16+n*2,17,22+n*2,11,30+n*2,8,w=2)
                line(h[3],16+n*2,17,19+n*2,14)
            line(h[0],15,27,16,21,22,17,28,15,34,10,w=2)
            line(h[2],35,8,43,11,48,19,49,26,w=2)
            line(h[3],39,10,44,13,46,16)
            line(h[0],35,10,39,15,44,18,48,25)
        else:
            for x,y,d in [(34,10,-1),(30,12,-1),(26,13,-1),(37,10,1),(41,13,1)]:
                poly(h[2],x,y,x+d*2,17,x+d*7,22,x+d*3,21,x-d*2,18,x-d*2,y,edge=h[0])
                line(h[3],x,15,x+d,18,x+d*3,20)
            line(h[2],14,31,15,22,18,16,22,12,w=2)
            line(h[3],15,28,17,21)
            line(oak[0],12,17,20,9,42,8,51,16,w=5)
            line(gold[2],13,16,21,9,42,8,50,15,w=2)
            for x in (24,40):
                oval(ink,x-8,3,x+8,18)
                oval(gold[1],x-7,4,x+7,17)
                oval(gold[3],x-7,4,x+7,15)
                oval(mint[0],x-5,5,x+5,15,ink)
                poly(mint[2],x-4,9,x-2,7,x+3,7,x-3,13,x-4,12)
                line(mint[4],x-3,10,x,7)
                line(mint[1],x+1,13,x+4,10)
                dot(gold[4],x-5,6,x-4,6,x-3,5,x+5,14)
            line(gold[3],31,10,33,10,w=2)
            spark(45-f,6+f,gold,2+f)
    elif i == 3:
        poly(h[1],15,25,17,15,24,9,40,9,47,16,48,25,44,23,43,19,39,17,36,19,32,17,24,17,20,19,18,25,edge=ink)
        line(h[2],19,21,21,16,26,14,35,14,41,16,w=3)
        line(h[3],24,15,29,13,33,15,37,14,42,17)
        line(h[0],35,16,37,18,38,16)
        poly(jade[1],6,44,10,34,11,19,17,10,28,4,36,3,44,6,51,13,55,24,55,34,59,42,52,46,49,38,47,22,44,17,32,12,22,15,18,20,16,37,11,44,edge=ink)
        poly(jade[2],9,41,12,29,13,18,19,10,29,5,36,4,45,8,36,7,25,11,16,19,14,32)
        poly(jade[2],37,6,46,9,51,16,54,30,51,24,48,16,43,12)
        line(jade[3],13,22,15,16,20,11,29,6,35,5,w=2)
        line(jade[4],17,14,21,10,28,7)
        line(jade[3],49,15,52,21,53,27)
        line(silver[1],12,41,15,31,16,19,21,14,32,10,43,14,48,19,50,33,54,41,w=2)
        line(silver[3],14,35,16,19,21,14,32,10,43,14,48,19,50,32)
        line(blue[3],18,17,22,14,30,11)
        gem(32,10,3,silver)
        gem(32,10,2,blue)
    elif i in (4,6):
        big = i == 6
        poly(h[1],13,25,13,14,21,7,34,4,45,8,51,14,49,27,45,28,43,19,23,17,17,25,edge=ink)
        curls = [(16,18),(20,12),(26,9),(33,8),(40,9),(46,13),(47,19),
                 (22,16),(29,14),(36,14),(41,15)]
        if big:
            curls = [(12,18),(15,12),(21,9),(28,7),(36,7),(44,9),(49,13),(50,20),
                     (20,17),(25,13),(33,12),(42,14),(17,21),(25,18),(32,18),(38,17)]
        for n,(x,y) in enumerate(curls):
            r = 5+(n%3 == 0) if big else 4+(n%2)
            oval(h[1],x-r,y-r,x+r,y+r,h[0])
            poly(h[0],x-r+1,y+1,x-1,y+3,x+3,y+1,x+1,y+4,x-2,y+4)
            line(h[2],x-r+1,y,x-2,y-r+2,x+1,y-r+2,x+3,y-1,w=2)
            if n%3 != 1:
                line(h[3],x-3,y-r+3,x-1,y-r+2,x+1,y-r+2)
            line(h[0],x-1,y+1,x+1,y+1,x+1,y-1,x,y-1)
        if big:
            line(h[0],33,19,32,23,28,25,25,24,w=2)
            line(h[2],48,20,48,24,46,26)
    elif i == 5:
        h = ramp('30202a 4b3333 745044 996a51 c89063')
        poly(h[0],14,26,14,17,17,12,23,8,29,7,39,7,46,11,50,17,50,26,47,26,45,20,42,17,34,18,24,17,20,18,17,25,edge=ink)
        poly(h[1],15,22,16,16,21,11,29,8,38,8,45,12,48,18,48,23,44,16,28,16,20,15)
        line(h[2],19,14,24,11,30,9,38,9,43,12,w=2)
        line(h[3],24,11,29,10,32,10)
        dot(h[2],18,17,22,14,24,15,28,13,30,14,33,13,38,12,40,14,43,14,45,17)
        dot(h[1],19,18,23,17,26,17,36,17,41,16)
    else:
        poly(h[1],14,27,13,19,17,13,24,8,33,6,42,8,48,13,51,21,49,28,45,31,44,23,40,19,31,16,24,16,19,18,16,25,edge=ink)
        line(h[2],15,21,18,15,25,10,35,8,42,9,w=2)
        line(h[3],18,15,23,12,30,10)
        line(h[0],21,16,28,13,40,11,44,12)
        line(h[2],27,15,36,13,44,14,48,17,w=2)
        line(h[3],35,13,41,14)
        line(h[0],34,16,42,17,48,22)
        line(h[2],41,18,47,20,49,24)
        line(gold[2],43,19,47,16,w=2)
        line(gold[4],44,19,47,17)
        line(pink[2],45,22,49,19,w=2)
        dot(pink[4],46,21,47,20)


def figure(i, f):
    base = canvas()
    hair_back(i)
    torso(i)
    head = canvas()
    face(i,f)
    locks(i,f)
    base.alpha_composite(head,(0,-f))
    return rim(base)

def die(x,y,p,f):
    poly(p[1],x-7,y-4,x+2,y-7,x+7,y-3,x+7,y+5,x-2,y+8,x-7,y+4,edge=ink)
    poly(p[3],x-6,y-4,x+2,y-6,x+6,y-3,x-2,y-1)
    poly(p[2],x-1,y,x+6,y-2,x+6,y+4,x-1,y+6)
    line(p[4],x-6,y-4,x-2,y-1,x+6,y-3)
    line(p[3],x-2,y,x-2,y+6)
    dot(ink,x-2,y-4,x+2,y-4)
    for dx,dy in ([(1,1),(4,0),(1,4),(4,3)] if f else [(1,4),(3,2),(5,0)]):
        box(white,x+dx,y+dy,x+dx+1,y+dy+1)
    dot(p[4],x-5,y-1,x-4,y+2,x-3,y+4)


def star(x,y,f):
    # A lucky comet with a faceted rim and an asymmetric wink.
    for scale,c in [(12,ink),(11,gold[1]),(10,gold[3]),(8,gold[4]),(7,'#ffde3d')]:
        pts = []
        for n in range(10):
            a = (n-2.5)*pi/5
            r = scale if n%2==0 else .60*scale
            pts.extend((x+round(r*cos(a)), y+round(r*sin(a))))
        poly(c,*pts)
    box(ink,x-3,y-2,x-2,y+1)
    if f:
        line(ink,x+1,y,x+2,y-1,x+4,y-1)
    else:
        box(ink,x+2,y-2,x+3,y+1)
    line(ink,x-1,y+2,x,y+3,x+2,y+2)
    dot(white,x-3,y-2)
    spark(x-5,y-4,gold,2+f)


def card(x,y,kind,d):
    p = pink if kind != 'spade' else violet
    poly(ink,x-5-d*2,y-7+d,x+5-d*2,y-7-d,x+5+d*2,y+7-d,x-5+d*2,y+7+d)
    poly(white,x-4-d*2,y-6+d,x+4-d*2,y-6-d,x+4+d*2,y+6-d,x-4+d*2,y+6+d)
    line(p[2],x-3+d*2,y+5+d,x+3+d*2,y+5-d)
    dot(p[2],x-3-d*2,y-5+d,x-3-d*2,y-4+d)
    if kind == '?':
        line(pink[1],x-3,y-2,x-2,y-3,x+1,y-3,x+2,y-2,x+2,y-1,x,y+1,w=2)
        box(pink[1],x,y+3,x+1,y+4)
    elif kind == 'heart':
        poly('#e02149',x-3,y-1,x-2,y-2,x,y-1,x+2,y-2,x+3,y-1,x+3,y,x,y+3,x-3,y)
    else:
        poly(ink,x,y-3,x+3,y,x+2,y+1,x-2,y+1,x-3,y)
        line(ink,x-1,y+3,x,y+1,x+1,y+3)


def gear(x,y,f):
    for n in range(8):
        a = n*pi/4 + f*pi/8
        dx,dy=round(8*cos(a)),round(8*sin(a))
        box(gold[1],x+dx-1,y+dy-1,x+dx+1,y+dy+1)
        line(gold[3],x+dx-1,y+dy-1,x+dx+1,y+dy-1)
    oval(gold[2],x-7,y-7,x+7,y+7,gold[4])
    oval(gold[0],x-5,y-5,x+5,y+5)
    oval(mint[0],x-4,y-4,x+4,y+4,mint[3])
    gem(x,y,2,mint)


def knight(x,y,f):
    poly(cyan[2],x-7,y+6,x-5,y+2,x,y-2,x-2,y-3,x-6,y,x-8,y-2,x-5,y-7,x-3,y-8,x-4,y-11,x,y-9,
         x+4,y-8,x+7,y-5,x+8,y+1,x+6,y+6,edge=cyan[4])
    poly(cyan[1],x+1,y-8,x+6,y-4,x+7,y,x+5,y+5,x,y+5,x+4,y,x+4,y-4)
    line(cyan[3],x-6,y-2,x-4,y-5,x-1,y-6,x+2,y-4)
    box(ink,x-3,y-6,x-2,y-5)
    box(cyan[1],x-8,y+6,x+8,y+9,cyan[3])
    line(white,x-7,y+6,x+2,y+6)
    spark(x+4,y-6,cyan,2+f)


def fist(x,y,p,side):
    poly(p[0],x-9,y+7,x-8,y-2,x-3,y-7,x+5,y-6,x+9,y-1,x+8,y+6,x+4,y+10,x-5,y+10,edge=ink)
    for n in range(4):
        dx=x+side*(n*4-6)
        dy=y-7+abs(n-1)
        box(p[1],dx-2,dy,dx+2,dy+7,ink)
        box(p[2],dx-1,dy+1,dx+1,dy+5)
        line(p[4],dx-1,dy+1,dx+1,dy+1)
        dot(p[3],dx-1,dy+2,dx,dy+2)
    box(p[1],x-7,y+1,x+7,y+5)
    line(p[2],x-side*7,y+2,x-side*4,y+4,x+side*4,y+4,w=2)
    poly(p[2],x+side*9,y+5,x+side*7,y,x+side*1,y,x-side*1,y+2,x+side*4,y+6,edge=ink)
    line(p[4],x+side*2,y+1,x+side*6,y+1)
    box(p[2],x-7,y+6,x+7,y+9,ink)
    line(p[4],x-5,y+7,x+5,y+7)
    gem(x,y+7,3,blue if p==silver else fire)


def system_window(x,y,w,h,f):
    box(blue[0],x,y,x+w,y+h,blue[2])
    line(blue[3],x,y+4,x,y,x+6,y)
    line(blue[3],x+w-5,y+h,x+w,y+h,x+w,y+h-4)
    for n in range(3):
        length = (w-5)*(4-n+f)//5
        line(blue[n+1],x+3,y+3+n*3,x+3+length,y+3+n*3)
        dot(blue[4],x+2,y+3+n*3)


def system_label(x,y,f):
    box(blue[0],x-17,y-4,x+17,y+4,blue[2])
    for v,row in enumerate(('757775','454247','727265','121245','727275')):
        for n,ch in enumerate(row):
            for u in range(3):
                if int(ch)&(4>>u):
                    dot(blue[4],x-11+n*4+u,y-2+v)
    for d in (-1,1):
        line(blue[3],x+13*d,y-2,x+15*d,y-2,x+15*d,y+2,x+13*d,y+2)
    dot(white,x-17+f*34,y-4)


def bolt(x,y,d,f):
    coords=(x,y,x+d*(7-f*3),y+9,x+d*2,y+9,x+d*(10-f),y+20,x+d*4,y+19,x+d*14,y+32)
    line(fire[1],*coords,w=5)
    line(fire[3],*coords,w=3)
    line(gold[4],*coords)


def effects(i,f):
    canvas()
    p=ACCENT[i]
    if i == 0:
        line(gold[2],4,48,2,38,5,27,11,18)
        line(gold[3],54,22,61,31,60,44)
    elif i in (1,2):
        for x,d in [(2,1),(61,-1)]:
            if i==1:
                line(p[2],x,36,x+1*d,20,x+9*d,12,x+16*d,19,x,36)
                line(p[1],x+d,20,x+14*d,26,x+9*d,12)
            else:
                line(p[2],x,42,x,28,x+5*d,23,x+5*d,16,x+13*d,8)
                line(p[1],x+3*d,40,x+3*d,30,x+9*d,24,x+9*d,18)
            gem(x+5*d,16+f,2,p)
    elif i==3:
        for x in (0,44):
            system_window(x,11+2*f,19,14,f)
            system_window(x+2,28-f,16,12,f)
        for x in (7,55):
            gem(x,6-f,3,blue)
    elif i==4:
        for x,y in [(2,18),(9,9),(54,7),(61,15),(60,35),(3,46)]:
            line(gold[2],x,y,32,45,w=2)
            line(gold[4],x,y,32,45)
    elif i==5:
        for x,d in [(1,1),(62,-1)]:
            poly(fire[1],x,47,x+d*5,34,x+d,27,x+d*6,29,x+d*4,11,x+d*12,19,x+d*9,8,x+d*24,19,x+d*23,48)
            poly(fire[2],x+d,49,x+d*6,32,x+d*4,24,x+d*10,28,x+d*8,13+f*4,x+d*20,27,x+d*21,53)
            bolt(x+d*2,12+5*f,d,f)
    elif i==6:
        for x,d,q in [(1,1,cyan),(62,-1,pink)]:
            line(q[2],x+d*8,6,x+d*2,12,x+d*7,12,x+d,23,x+d*7,21,x+d*5,38,w=3)
            line(q[4],x+d*8,6,x+d*2,12,x+d*7,12,x+d,23)
            for n in range(4):
                line(q[3],x,27+n*7+f,x+d*(n+4),27+n*7+f)
    else:
        for n in range(7):
            y=12+n*6+f*2
            q=pink if n%2 else cyan
            x=63-(n*7+f*4)%9
            poly(q[1],32,y+13,x-8,y+1,x,y,43,y+13)
            line(q[3],40,y+8,x,y,w=2)
            line(q[4],47,y+5,x-2,y+1)
        line(cyan[3],1,38,9,34,14,34)
        line(pink[2],4,32,12,29,w=2)
    return art


def props(i,f):
    canvas()
    if i==0:
        card(10,45-f*2,'spade',-1)
        card(16,44-f,'heart',1)
        card(55,34+f*2,'heart',-1)
        for x,y,d in [(16,52,1),(49,47,-1)]:
            poly(SKIN[0][2],x-5*d,y,x+2*d,y+2,x+5*d,y-2,x+6*d,y,x+1*d,y+6,x-4*d,y+6,edge=ink)
            line(SKIN[0][4],x-4*d,y+1,x+d,y+3,x+4*d,y)
            line(gold[2],x-5*d,y+5,x+d,y+7,w=3)
            line(gold[4],x-5*d,y+4,x+d,y+6)
    elif i==1:
        knight(12,44-f*2,f)
        poly(cyan[0],40,49,50,44,62,49,52,55,edge=cyan[3])
        for n in (1,2,3):
            line(cyan[2],40+n*3,49-n,52+n*3,55-n-1)
            line(cyan[2],40+n*3,49+n,50+n*3,44+n)
        gem(51,42+f,3,cyan)
    elif i==2:
        gear(53,42-2*f,f)
        line(gold[0],8,41,20,61,w=6)
        line(gold[2],8,41,20,61,w=4)
        line(gold[4],7,41,19,61)
        poly(gold[2],4,32,7,38,12,37,13,35,10,29,15,31,18,37,15,43,9,46,3,42,2,36,edge=gold[0])
        line(gold[4],4,33,7,39,13,37,14,35,11,30)
        line(gold[3],4,40,9,43,14,41,16,37)
        box(oak[1],12,50,21,57,ink)
        for y in (51,54):
            line(oak[3],13,y,18,y-1,w=2)
        gem(17,58,2,mint)
    elif i==3:
        fist(12,47-f,silver,1)
        system_label(44,55-f,f)
    elif i==4:
        star(13,40-f*2,f)
        die(53,46+f*2,violet,f)
    elif i==5:
        for x,d in [(12,1),(51,-1)]:
            y=48-f*2
            fist(x,y,gold,d)
            line(fire[2],x-d*11,y-6,x-d*6,y-11,x+d*5,y-11,x+d*10,y-6,w=3)
            line(gold[4],x-d*10,y-5,x-d*6,y-10,x+d*5,y-10,x+d*8,y-7)
            line(fire[3],x-d*10,y+6,x-d*6,y+10,x+d*5,y+11,x+d*11,y+4)
    elif i==6:
        card(53,39-f*2,'?',1-2*f)
        die(10,47+f,cyan,f)
    else:
        for x,d in [(14,-1),(37,1)]:
            poly(pink[2],x,16,x+5*d,14,x+7*d,7-f*2,x+8*d,15,x+5*d,20,x,19,edge=wine)
            line(pink[4],x+d,16,x+5*d,15,x+6*d,13)
        poly(pink[2],5,54,10,55,14,52,18,53,18,57,10,62,edge=ink)
        line(pink[4],10,56,14,53,16,53)
    return rim(art)


def portrait(i,f):
    layer=effects(i,f)
    layer.alpha_composite(figure(i,f),(-4 if i==7 else 0,0))
    layer.alpha_composite(props(i,f))
    canvas()
    if i==6:
        line(cyan[2],2,55,10,57,20,56,30,53)
        line(cyan[4],12,57,22,55)
        line(pink[2],43,49,53,50,59,48,62,43)
        line(pink[4],46,49,53,50)
    if i==7:
        for n,q in enumerate([pink,cyan]):
            y=43+n*6+f
            poly(q[2],2,y+9,24,y+12,45,y+6,63,y-3,53,y+5,35,y+11,21,y+13)
            line(q[4],26,y+11,44,y+6,61,y-2)
    if i==0:
        line(gold[2],42,43,47,45,57,43,60,40)
        line(gold[4],50,45,58,42)
    coords = [
        [(6,24),(52,12),(57,44),(23,52),(8,36)],
        [(5,27),(57,24),(21,42),(57,52)],
        [(8,19),(58,24),(48,36),(17,42)],
        [(10,24),(56,31),(23,52),(49,14)],
        [(6,18),(53,24),(58,11),(22,49),(45,38),(59,36)],
        [(5,29),(56,12),(20,41),(46,52)],
        [(6,25),(56,19),(20,50),(44,46)],
        [(5,23),(56,16),(49,38),(9,45)]
    ][i]
    for n,(x,y) in enumerate(coords):
        q = ([blue,fire,gold,blue,gold,fire][n] if i==4 else
             cyan if n%2 and i in (6,7) else pink if i==7 else ACCENT[i])
        spark(x,y+f*(1 if n%2 else -2),q,2+(f+n)%2)
        dot(q[3],x+3,y+3-f,x-3,y-4+f)
    layer.alpha_composite(art)
    return layer



def candle(x,y,f):
    box(ink,x-3,y-2,x+3,y)
    box(gold[1],x-2,y-2,x+2,y-1)
    box(ivory[2],x-1,y-8,x+1,y-3)
    line(white,x-1,y-8,x-1,y-4)
    poly(fire[3],x-2,y-10,x+f,y-15+f,x+2,y-10,x,y-8)
    line(gold[4],x,y-9,x+f,y-12)


def torch(x,y,f):
    for n,c in enumerate([oak[1],oak[2],oak[3],gold[2]]):
        r=10-2*n
        oval(c,x-r,y-r,x+r,y+r)
    box(ink,x-1,y+3,x+1,y+11)
    box(gold[0],x-3,y+3,x+3,y+5,ink)
    line(gold[3],x-2,y+3,x+2,y+3)
    poly(gold[3],x-2,y+2,x-3,y-2,x,y-7,x+f,y-3,x+2,y-4,x+2,y+2)
    line(white,x,y+2,x-f,y-2)


def tavern(f):
    cast = [miniature(i,f) for i in range(8)]
    gm = figure(3,f).resize((36,36),0)
    canvas((320,48),oak[1])
    for x in range(0,320,9):
        line(oak[0],x,0,x,38)
        line(oak[2],x+1,0,x+1,35)
        line(oak[2],x+5,4,x+5,13)
    for x in (4,78,244,315):
        for y in (8,17):
            box(oak[0],x-19,y,x+19,y+2)
            line(oak[3],x-18,y,x+18,y)
            for k,q in enumerate([jade,rose,gold,cyan,rose,jade]):
                u=x-15+6*k
                box(q[1],u-1,y-4,u+2,y-1)
                line(q[2],u,y-6,u,y-2)
                dot(q[4],u,y-4)
    for x in (44,116,204,276):
        oval(ink,x-13,-1,x+13,26)
        box(ink,x-13,12,x+13,30)
        oval('#292353',x-11,1,x+11,24)
        box('#292353',x-11,12,x+11,27)
        line(oak[0],x,1,x,28,w=2)
        line(oak[0],x-12,11,x+12,11,w=2)
        dot(silver[3],x-4,5,x+6,8,x+4,18,x-7,16)
    for x in (9,74,130,191,251,312):
        torch(x,10,f)
    poly(ink,133,31,133,10,140,12,148,5,160,-1,172,5,180,12,187,10,187,31)
    poly(jade[1],135,30,135,13,142,14,160,1,178,14,185,13,185,30,edge=gold[2])
    for x in (135,185):
        gem(x,11,3,gold)
    for x,y,i in [(31,8,0),(65,4,1),(98,1,2),(207,1,4),(237,3,5),(265,5,6),(294,9,7)]:
        art.alpha_composite(cast[i],(x-16,y))
    art.alpha_composite(gm,(142,0))
    system_window(115,17-f,26,12,f)
    system_window(177,18+f,15,12,f)
    poly(ink,0,47,37,35,100,29,220,29,283,35,319,47)
    poly('#8c1834',5,47,42,36,100,30,220,30,278,36,314,47,edge=gold[2])
    poly('#c6253a',27,47,64,35,110,31,210,31,255,35,293,47)
    poly(jade[0],72,47,107,31,213,31,248,47,edge=gold[3])
    poly(jade[1],81,47,111,32,209,32,239,47)
    for y in (35,39,43):
        line(jade[2],122,y,198,y)
    for x in range(124,200,5):
        line(jade[2],x,32,x,47)
    for x,y,q,coords in [(130,34,cyan,'00011021'),(152,34,gold,'00010212'),(171,38,pink,'00102011'),(189,34,mint,'00101121')]:
        for dx,dy in zip(coords[::2],coords[1::2]):
            u,v=x+int(dx)*5,y+int(dy)*4
            box(q[1],u,v,u+4,v+3)
            box(q[2],u,v,u+3,v+2)
            line(q[4],u,v,u+3,v)
    for x,y in [(15,47),(82,41),(226,41),(304,47)]:
        candle(x,y,f)
    card(47,42,'spade',-1)
    card(54,41,'heart',1)
    gear(111,41,f)
    star(211,39-f,f)
    die(269,40,violet,f)
    for x in [68,251]:
        oval(ink,x-5,41,x+5,44)
        oval(gold[2],x-4,40,x+4,42)
        dot(gold[4],x-2,41,x-1,41)
    return art


def column(x,p):
    box(ink,x-8,0,x+8,41)
    box(p[1],x-6,1,x+6,39)
    box(p[2],x-4,1,x+3,38)
    line(p[3],x-4,1,x-4,39)
    line(p[0],x+2,1,x+2,39)
    for y in (0,32):
        box(p[0],x-9,y,x+9,y+6,ink)
        box(p[2],x-8,y+1,x+8,y+3)
        line(p[3],x-7,y+1,x+6,y+1)
        line(p[1],x-7,y+5,x+7,y+5)


def drape(x,p,q):
    poly(p[0],x-14,0,x+14,0,x+11,26,x,33,x-11,26,edge=ink)
    poly(p[1],x-11,0,x+11,0,x+8,25,x,30,x-8,25,edge=q[2])
    poly(p[2],x-9,0,x-4,0,x-5,24,x-7,25)
    line(p[2],x+8,1,x+6,24)
    gem(x,15,5,q)
    gem(x,15,3,p)


def monolith(x,y,f):
    poly(blue[0],x-7,y+6,x,y,x+7,y+6,x+7,y+27,x,y+32,x-7,y+27,edge=blue[2])
    line(blue[3],x-6,y+22,x-6,y+6,x,y+1)
    line(blue[1],x+4,y+6,x+4,y+26,x,y+30,w=2)
    for dy in (7,14,21):
        line(blue[3],x-3,y+dy,x+2,y+dy+3,x-3,y+dy+6)
        dot(blue[4],x-3,y+dy+6)
    spark(x+4,y+4+f*2,blue)


def rubble(x,y,p):
    poly(p[1],x-9,y+1,x-7,y-6,x-3,y-9,x+5,y-7,x+8,y,x+5,y+2,x-7,y+3,edge=ink)
    poly(p[2],x-7,y-5,x-3,y-8,x+4,y-6,x+1,y-3)
    line(p[3],x-7,y-5,x,y-3,x+2,y+1)
    line(p[0],x-3,y-5,x-1,y-4,x-3,y-1,x-2,y+1)


def arena(f):
    for x in (0,53,113,207,267,319):
        poly('#502062',x-5,0,x+5,0,160,43,143,42)
        poly('#80307e',x-2,0,x+2,0,156,41,151,41)
    for x in (48,272):
        for r,c in [(22,ink),(21,gold[1]),(19,violet[0]),(16,violet[1])]:
            oval(c,x-r,19-r,x+r,19+r)
        for n in range(16):
            a=n*pi/8
            dx,dy=round(19*cos(a)),round(19*sin(a))
            box(gold[4] if (n+f)%2 else pink[2],x+dx-1,18+dy,x+dx+1,19+dy)
        star(x,20-f*2,f)
    for x in (94,226):
        box(gold[1],x-20,13,x+20,36,ink)
        box(gold[3],x-18,15,x+18,33)
        for u in (x-11,x,x+11):
            box(white,u-5,17,u+5,31,ink)
            line(pink[1],u-2,20,u+3,20,u,26,u,28,w=2)
            line(pink[2],u-3,19,u+2,19)
        for u in range(x-15,x+16,6):
            dot(gold[4],u,14,u,34)
        for k in (-1,1):
            line(gold[1],x+20*k,23,x+23*k,23,x+23*k,11,w=2)
            oval(pink[2],x+23*k-3,7,x+23*k+3,13,ink)
            dot(white,x+23*k-1,9)


def chamber(i,f):
    hero=figure(i,f).resize((48,48),0)
    p=[plum,cyan,mint,blue,violet,fire,pink,cyan][i]
    q=[rose,jade,oak,jade,pink,gold,violet,pink][i]
    canvas((320,48),ink)
    for y in range(0,37,6):
        for x in range(-(y%12),320,12):
            box(p[0],x,y,x+10,y+4)
    for x in (25,90,160,230,295):
        oval(ink,x-28,-5,x+28,49)
        oval(q[0],x-26,-3,x+26,48)
        oval(ink,x-23,0,x+23,45)
        for k in range(6):
            line(p[0],x-17+7*k,9,x-17+7*k,38)
    if i == 4:
        arena(f)
    elif i == 5:
        for x in (20,70,113,207,250,300):
            column(x,oak)
            gem(x,8,4,gold)
            bolt(x-5,1+f,1,f)
            line(gold[2],x-6,29,x-1,21,x-5,22,x+1,14)
        for x in (45,94,226,275):
            drape(x,fire,gold)
    elif i == 3:
        for x in (16,83,237,304):
            drape(x,jade,silver)
        for x in (42,62,107,213,258,278):
            monolith(x,2+(x//10%3)*2+f,f)
        for x in (120,200):
            column(x,silver)
            gem(x,9,4,blue)
    else:
        for x in (14,102,218,306):
            column(x,oak if i in (0,2) else silver)
            gem(x,9,4,p)
        for x in (36,124,196,284):
            drape(x,q,gold if i in (0,2) else p)
        for x in (69,251):
            if i==0:
                card(x-9,18-f,'spade',-1)
                card(x,16+f,'heart',1)
                card(x+9,18-f,'spade',1)
                spark(x+6,9,gold,3)
            if i==1:
                for v in range(4):
                    for u in range(6):
                        dx=x-17+u*6
                        box(cyan[(u+v)%2],dx,26+v*3,dx+5,28+v*3)
                knight(x,16-f,f)
            if i==2:
                for dx in (-11,11):
                    line(gold[0],x+dx,0,x+dx,25,w=3)
                    gear(x+dx,10+dx//2,f)
                gear(x,25,f)
            if i==6:
                die(x-8,23+f,cyan,f)
                card(x+7,15-f,'?',1-2*f)
                spark(x-7,10,pink,3)
            if i==7:
                for v in range(4):
                    u=x+v*7+f*3-18
                    line(cyan[3] if v%2 else pink[2],u-4,11,u+4,18,u-4,25,w=4)
                    line(white,u-4,11,u+4,18,u-4,25)
                for v in range(3):
                    line(pink[3],x-23+4*v,29+v*2,x+9+v*5,29+v*2)
    # Dais and reflected light.
    box(ink,0,37,319,47)
    line(q[2],0,38,319,38)
    for y in (40,44):
        for x in range(-12 if y==44 else 0,320,24):
            box(q[0],x,y,x+22,y+2)
            line(q[1],x+1,y,x+17,y)
    for d in (-1,1):
        x=160+d*25
        poly(q[1],x,39,x,6,x+d*8,0,x+d*8,31,x+d*15,38,edge=ink)
        line(p[3],x,38,x,6,x+d*7,0)
        gem(x+d*5,9,4,p)
    art.alpha_composite(hero,(136,0))
    for n in range(2):
        box(q[0],129-n*7,40+n*4,191+n*7,44+n*4,ink)
        line(q[3],130-n*7,41+n*4,190+n*7,41+n*4)
    for x in (137,160,183):
        gem(x,43,3,gold if i==4 else p)
    if i==3:
        system_label(95,32-f,f)
        system_label(225,32+f,f)
        for x in (6,48,249,290):
            system_window(x,26+f,23,12,f)
    elif i==4:
        for x in (12,118,202,308):
            die(x,38-2*f,violet if x%3 else pink,f)
        for x in (69,251):
            star(x,37-f,f)
    elif i==5:
        for x in (7,27,51,80,113,207,240,269,293,312):
            rubble(x,43-x%4,silver)
            spark(x-4,33+f*2,gold)
        for x,d in [(134,1),(185,-1)]:
            fist(x,34-f,gold,d)
    else:
        for x in (26,94,226,294):
            candle(x,45,f)
        for x in (9,119,201,310):
            if i==0:
                card(x,38-f,'heart',1 if x%2 else -1)
            elif i==1:
                gem(x,36-f,5,cyan)
            elif i==2:
                gear(x,38,f)
            elif i==6:
                die(x,37+f,pink,f)
            else:
                spark(x,35+f,pink,4)
    for n in range(10):
        x=9+29*n+4*f
        if not 135<x<186:
            spark(x,4+(n*13)%31,p,1+(n+f)%3)
    return art



LEVELS = ['isa_parlor','cawa_gambit','ari_workshop','dada_citadel','stefano_arena','ico_colosseum','ferdi_arcade','maty_rush']


def save_strip(name, frames):
    w,h=frames[0].size
    strip=Image.new('RGBA',(len(frames)*w,h))
    for n,frame in enumerate(frames):
        strip.paste(frame,(w*n,0))
    frames[0].save(ROOT/(name+'.png'),optimize=True)
    strip.save(ROOT/(name+'_anim.png'),optimize=True)
    return strip


def label(x,y,name,color=white):
    # Pillow's built-in bitmap font avoids runtime font dependencies.
    from PIL import ImageFont
    pen.text((x,y),name.upper(),fill=color,font=ImageFont.load_default_imagefont())


def gallery(portraits,banners):
    canvas((672,548),'#151321')
    for i,strip in enumerate(portraits):
        x,y=12+(i%4)*164,7+i//4*95
        box('#242138',x,y,x+155,y+89)
        line(ACCENT[i][2],x,y,x+155,y)
        label(x+9,y+3,'0'+str(i+1)+'  '+FRIENDS[i],ACCENT[i][4])
        art.alpha_composite(strip.crop((0,0,64,64)),(x+8,y+18))
        art.alpha_composite(strip.crop((64,0,128,64)),(x+84,y+18))
    for n,(name,strip) in enumerate(banners.items()):
        x,y=12+(n%2)*328,201+n//2*69
        label(x,y,name.replace('_',' '),gold[4])
        art.alpha_composite(strip.crop((0,0,320,48)),(x,y+13))
    art.resize((2016,1644),0).save(ROOT/'friends_contact_sheet.png',optimize=True)


def campaign():
    portraits=[save_strip('friend_'+name,[portrait(i,f) for f in (0,1)]) for i,name in enumerate(FRIENDS)]
    banners={'friends_tavern':save_strip('friends_tavern_banner',[tavern(f) for f in (0,1)])}
    for i in [3,4,5,0,1,2,6,7]:
        name=LEVELS[i]
        banners[name]=save_strip(name+'_banner',[chamber(i,f) for f in (0,1)])
    gallery(portraits,banners)



def miniature(i,f):
    small=figure(i,0).resize((32,32),Image.Resampling.NEAREST)
    canvas((32,32))
    art.alpha_composite(small)
    s=SKIN[i]
    # At half resolution single-pixel features can vanish. Redraw the face.
    poly(s[3],10,12,22,12,22,17,19,20,13,20,10,17)
    for x in (12,19):
        line(HAIR[i][0],x-2,11,x,11,x+1,12 if i in (4,5) else 11)
        if i in (1,3):
            c=ink if i==1 else '#80545a'
            box(c,x-3,12,x+3,16)
            box(s[3],x-2,13,x+2,15)
            dot(c,15,13,16,13)
        if (i==5 and not f) or (i in (0,6,7) and f and x==19):
            line(ink,x-2,14,x-1,13,x+1,13,x+2,14)
        else:
            line(ink,x-2,13,x+1,13)
            line(white,x-2,14,x+2,14)
            box(blue[2] if i==3 else ink,x-1,13,x,15)
            dot(white,x-1,13)
        dot(s[2],x,17,x+1,17)
    line(wine,13,18,14,19,17,19,19,18)
    if i not in (3,4,7):
        line(white,14,18,17,18)
    if i==7:
        dot(lip,15,20,16,20)
    if i==6:
        line(dark[0],9,12,13,11,16,10,w=2)
    if i==3:
        line(blue[3],18,14,21,14)
    return art


def dash(x,y,q):
    for n in range(2):
        u=x-6+n*8
        line(q[0],u,y-7,u+6,y,u,y+7,w=6)
        line(q[2],u,y-7,u+6,y,u,y+7,w=4)
        line(q[4],u-1,y-7,u+5,y,u-1,y+7)
    line(pink[3],x-10,y,x-5,y)
    line(pink[2],x-9,y+3,x-5,y+3)


def ability(i,f):
    if i==0:
        card(8,12,'spade',-1)
        card(15,11,'heart',1)
        spark(6,5,gold)
    elif i==1:
        knight(12,12,f)
    elif i==2:
        gear(12,12,f)
    elif i==3:
        system_window(2,5,19,14,f)
        gem(17,16,5,blue)
    elif i==4:
        star(12,12,f)
    elif i==5:
        fist(11,11,gold,1)
        spark(6,5,fire)
    elif i==6:
        card(11,12,'?',1-2*f)
        spark(19,5,cyan)
    elif i==7:
        dash(12,12,cyan)


def special(i,f):
    if i==0:
        for x,y,d,q in [(3,8,1,gold),(20,16,-1,pink)]:
            line(q[2],x,y,x+12*d,y,w=4)
            line(q[4],x,y-1,x+12*d,y-1)
            u=x+12*d
            poly(q[3],u,y-5,u+d*6,y,u,y+5)
            line(q[4],u,y-5,u+5*d,y)
    elif i==1:
        line(cyan[3],12,19,12,12,5,5,w=2)
        line(cyan[2],12,12,19,5,w=2)
        gem(12,18,3,gold)
        gem(5,5,3,cyan)
        gem(18,5,3,cyan)
        dot(white,11,12,12,12)
    elif i==2:
        line(oak[0],4,19,16,7,w=7)
        line(gold[2],4,19,16,7,w=5)
        line(gold[4],3,18,15,6)
        poly(gold[2],10,10,10,5,14,2,17,2,14,6,17,9,21,6,21,10,17,14,14,14,edge=gold[1])
        line(gold[4],11,8,11,5,14,3,16,3)
        line(gold[3],14,7,17,10,20,8)
        gem(5,18,2,mint)
    elif i==3:
        fist(11,11,silver,1)
        spark(18,7,blue,3)
    elif i==4:
        die(11,12,violet,f)
        spark(18,6,gold,3)
    elif i==5:
        poly(fire[2],13,2,20,2,14,10,20,10,5,22,10,13,4,13)
        poly(gold[3],14,3,17,3,11,11,17,11,8,18,12,12,7,12)
        line(gold[4],14,4,8,11)
        spark(5,6,fire)
    elif i==6:
        die(12,12,cyan,f)
        line(pink[3],1,8,8,8,5,11,9,11)
        line(pink[3],16,16,22,16)
    elif i==7:
        poly(pink[2],3,3,9,8,15,8,20,3,20,13,12,21,3,13,edge=pink[0])
        poly(pink[1],5,11,12,15,18,11,12,19)
        line(white,6,11,10,13,w=2)
        line(white,17,11,14,13,w=2)
        line(ink,10,16,13,16,15,15)


def target(i):
    p=ACCENT[i]
    for x,d in [(2,1),(21,-1)]:
        for y,v in [(2,1),(21,-1)]:
            line(p[2],x,y+5*v,x,y,x+5*d,y,w=2)
            dot(p[4],x,y)
    for n in range(3):
        for m in range(3):
            x,y=5+n*5,5+m*5
            box(p[0],x,y,x+3,y+3)
            if ['010111010','100101110','101010101','111101111','101010111','010010111','011110001','100010001'][i][3*m+n]=='1':
                box(p[2],x,y,x+3,y+3)
                line(p[4],x,y,x+2,y)
                line(p[1],x+1,y+3,x+3,y+3)
    dot(white,11,11,12,11,11,12,12,12)


def ui_icon(i,k):
    if k==0:
        head=miniature(i,0).crop((5,2,27,24))
        canvas((24,24))
        p=ACCENT[i]
        oval(p[1],0,0,23,23,ink)
        oval(p[0],1,1,22,22,p[3])
        art.alpha_composite(head,(1,1))
        line(p[2],4,19,7,22,16,22,19,19)
        line(p[4],7,21,15,21)
        gem(12,21,1,p)
        return art
    canvas((24,24))
    if k==1:
        ability(i,0)
    if k==2:
        special(i,0)
    if k==3:
        target(i)
    return rim(art)


def cast_fx(i,f):
    p=ACCENT[i]
    canvas((48,48))
    x,y=24,24
    if i==0:
        for n in (-1,1):
            u,v=x+n*(14-f*8),y+n*(5-f*3)
            line(gold[2],u+n*7,v+n*4,u,v)
            card(u,v,'heart' if n==1 else 'spade',n)
    elif i==1:
        for n in range(4):
            for m in range(4):
                u=24+(n-m)*5
                v=30+(n+m-3)*2
                poly(cyan[(n+m)%2],u-5,v,u,v-2,u+5,v,u,v+2,edge=cyan[2])
        line(gold[3],12,31,21,35,34,29,w=2)
        knight([13,15,24,33][f],[21,13,11,19][f],f%2)
    elif i==2:
        for r in (12+f*3,16+f*2):
            oval(None,x-r,y-r,x+r,y+r,mint[1])
        gear(x,y,f%2)
        for n in range(4):
            a=pi*n/2+f*pi/8
            gem(x+round(17*cos(a)),y+round(17*sin(a)),3,gold)
    elif i==3:
        for d in (-1,1):
            u=x+(20-f*3)*d
            line(blue[2],u-5*d,9,u,9,u,38,u-5*d,38,w=2)
        system_window(10,12,27,21,f%2)
        line(blue[3],4,14+f*6,43,14+f*6)
        gem(x,y,5,blue)
    elif i==4:
        for n in range(8):
            a=pi*n/4+f*pi/8
            r=10+f*3
            line([gold,blue,fire,violet][n%4][3],24+round(9*cos(a)),24+round(9*sin(a)),24+round(r*cos(a)),24+round(r*sin(a)),w=2)
        star(x,y+[4,0,-3,0][f],f%2)
    elif i==5:
        for r in [6+5*f,10+4*f]:
            oval(None,x-r,y-r,x+r,y+r,fire[2])
        for n in range(8):
            a=pi*n/4
            r=9+f*4
            line(gold[3],24+round(8*cos(a)),24+round(8*sin(a)),24+round(r*cos(a)),24+round(r*sin(a)),w=2)
        fist(x,[14,19,24,22][f],gold,1)
    elif i==6:
        for n in range(6):
            u=(n*23+f*11)%34+2
            line((cyan if n%2 else pink)[3],u,7+n*6,u+8,7+n*6,w=2)
        a=f*pi/3
        die(x+round(12*cos(a)),y+round(12*sin(a)),cyan,f%2)
        card(x-round(12*cos(a)),y-round(12*sin(a)),'?',1-2*(f%2))
    else:
        u=10+f*9
        for n in range(5):
            q=cyan if n%2 else pink
            v=13+n*5
            line(q[2],max(1,u-20-n*3),v+5,u+1,v,w=2)
            dot(q[4],u-5,v+1)
        dash(u,y,cyan)
    for n in range(4):
        a=n*pi/2+f*pi/6+pi/4
        r=15+f*2
        spark(x+round(r*cos(a)),y+round(r*sin(a)),p,2+(n+f)%2)
    return art


def abilities():
    atlas=Image.new('RGBA',(96,192))
    effects=Image.new('RGBA',(192,384))
    for i,name in enumerate(FRIENDS):
        for k in range(4):
            atlas.alpha_composite(ui_icon(i,k),(24*k,24*i))
            effects.alpha_composite(cast_fx(i,k),(48*k,48*i))
    atlas.save(ROOT/'friends_icons_24.png',optimize=True)
    effects.save(ROOT/'friends_fx_48.png',optimize=True)
    canvas((400,470),'#151321')
    label(7,5,'Friend')
    for k,title in enumerate(('Map','Skill','Alt','Aim')):
        label(60+k*32,5,title)
    label(207,5,'Ability animation  /  4 frames')
    for i,name in enumerate(FRIENDS):
        y=20+56*i
        box('#242138',5,y,394,y+52)
        line(ACCENT[i][2],5,y,5,y+52)
        label(11,y+20,name,ACCENT[i][4])
        for k in range(4):
            art.alpha_composite(atlas.crop((k*24,i*24,k*24+24,i*24+24)),(60+k*32,y+14))
        art.alpha_composite(effects.crop((0,i*48,192,i*48+48)),(199,y+2))
    art.resize((1200,1410),0).save(ROOT/'friends_abilities_sheet.png',optimize=True)


if __name__ == '__main__':
    campaign()
    abilities()

