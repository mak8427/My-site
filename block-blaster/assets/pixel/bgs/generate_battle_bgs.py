"""Run with Python and Pillow. Coordinates are native game pixels."""
import sys
from pathlib import Path
from math import sin, cos, pi, hypot
from random import Random
from PIL import Image, ImageColor

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent))
from generate_friends import (canvas, box, poly, oval, line, dot, gold, silver,
    cyan, blue, pink, jade, mint, rose, fire, violet, coal, ivory, brown, oak, white)
from generate_adventure import I, plate, orb, gear, flame, die, chest

WORLDS = '1_cellar 2_fortress 2_foundry 4_casino 3_colosseum 6_carnival 7_speedway 4_citadel'.split()
BASE = '#462333 #242947 #2b2b3c #093937 #592932 #361942 #1f2041 #19183a'.split()
LIGHTS = [
    [gold,mint,fire,rose,pink], [cyan,blue,mint,blue,gold],
    [cyan,gold,blue,fire,gold], [jade,pink,gold,mint,gold],
    [fire,gold,cyan,fire,fire], [violet,mint,fire,pink,violet],
    [pink,cyan,blue,mint,cyan], [violet,fire,blue,cyan,gold]]
FX = """torch spores torch embers embers
runes runes runes lightning runes
steam embers gears steam gears
chips spores chips starr starr
torch embers runes lava lava
confetti spores embers confetti confetti
lightning lightning lightning lightning lightning
void lava void lightning void""".split()
BAYER = ((0,8,2,10),(12,4,14,6),(3,11,1,9),(15,7,13,5))


def mix(a,b,t):
    return '#%02x%02x%02x' % tuple(round(u+(v-u)*t) for u,v in
        zip(ImageColor.getrgb(a),ImageColor.getrgb(b)))


def glow(x,y,p,r=20):
    lights.append((x,y,p[2],r))


def illuminate():
    pixels = art.load()
    for x,y,c,r in lights:
        rgb = ImageColor.getrgb(c)
        for j in range(max(0,y-r),min(240,y+r+1)):
            for i in range(max(0,x-r),min(160,x+r+1)):
                k = max(0,1-hypot(i-x,j-y)/r)
                if k:
                    level = int(10*k*k+BAYER[j%4][i%4]/16)
                    pixels[i,j] = tuple(min(255,a+b*level//25)
                        for a,b in zip(pixels[i,j],rgb))+(255,)


def masonry(w,h):
    for y in range(-4,68,h):
        for x in range(-w+(y//h%2)*w//2,160,w):
            c = mix(base,white,rng.choice([.01,.04,.07]))
            box(c,x+1,y+1,x+w-1,y+h-1)
            line(mix(c,white,.09),x+1,y+h-2,x+1,y+1,x+w-2,y+1)
            for _ in range(5):
                dot(base,x+rng.randrange(2,w),y+rng.randrange(2,h))
            if rng.randrange(4)==0:
                line(I,x+5,y,x+8,y+3,x+6,y+5)


def sky(p):
    for y in range(68):
        line(mix(I,p[2],y/92),0,y,159,y)
    for _ in range(75):
        dot(rng.choice(p[2:]),rng.randrange(160),rng.randrange(54))
    for k in (0,1):
        for x in range(-5,170,9):
            y=rng.randrange(32,56)+k*9
            box((base,I)[k],x,y,x+8,68)
            for j in range(y+3,66,5):
                dot(rng.choice([p[2],p[3],I]),x+3,j)


def pillar(x,p=coal):
    plate(p,x-6,-4,12,72)
    for u in (-3,1,4):
        line(p[1],x+u,6,x+u,59)
    for y in (0,56,62):
        plate(p,x-9,y,18,6)
        line(gold[2],x-7,y+2,x+7,y+2)


def arch(x,y,r,p=coal,c=I):
    for d,col in enumerate((I,p[3],p[2],p[2],p[1],I,c)):
        a=r-d
        oval(col,x-a,y-a,x+a,y+a)
        box(col,x-a,y,x+a,68)
    for t in range(7):
        a=t*pi/6
        line(I,x+int(r*cos(a)),y-int(r*sin(a)),
             x+int((r-5)*cos(a)),y-int((r-5)*sin(a)))
    plate(p,x-3,y-r-1,6,8)


def torch(x,y):
    plate(oak,x-2,y,4,13)
    flame(x,y,x%2)
    plate(gold,x-6,y,12,4)
    glow(x,y-5,fire,27)


def jewel(x,y,r,p):
    poly(p[2],x,y-r,x+r//2,y,x,y+r,x-r//2,y,edge=I)
    poly(p[4],x,y-r+2,x,y+2,x-r//2+1,y)
    line(p[3],x,y+2,x+r//2-1,y,x,y+r-2)
    glow(x,y,p)


def banner(x,y,p):
    poly(p[1],x-10,y,x+10,y,x+10,y+30,x,y+41,x-10,y+30,edge=I)
    line(gold[3],x-8,y,x-8,y+29,x,y+37,x+8,y+29,x+8,y)
    plate(gold,x-12,y,24,4)
    jewel(x,y+19,10,gold)


def curtains(p):
    for x,d in ((0,1),(159,-1)):
        for i in range(46,-1,-1):
            u=x+d*i
            line(p[(i//4)%3],u,0,x+d*int(i*.26),38,x+d*int(i*.58),68)
        plate(gold,min(x,x+d*14),37,14,4)


def disc(x,y,r,p):
    for d,c in enumerate((I,p[3],p[1],p[2],I,p[0])):
        a=r-d
        oval(c,x-a,y-a,x+a,y+a)
    for i in range(12):
        t=i*pi/6
        dot(p[4],x+round((r-3)*cos(t)),y+round((r-3)*sin(t)))


def star(x,y,r):
    pts=[]
    for i in range(10):
        a=i*pi/5
        b=r if i%2==0 else r*.46
        pts.extend((x+round(b*sin(a)),y-round(b*cos(a))))
    poly(gold[2],*pts,edge=I)
    line(gold[4],x-r+2,y-r//4,x-2,y-r//4,x,y-r+2,x+2,y-r//4)
    glow(x,y,gold,28)


def pipe(x,y,u,v,p=coal):
    for w,c in zip((10,8,5,2),(I,p[1],p[2],p[3])):
        line(c,x,y,u,v,w=w)
    if x==u:
        for j in range(y+4,v-4,23):
            plate(p,x-6,j,12,5)
    else:
        for i in range(x+4,u-4,28):
            plate(p,i,y-6,5,12)


def barrel(x,y):
    orb(oak,x,y,12,15)
    for i in range(-8,10,4):
        line(oak[1],x+i,y-11,x+i,y+12)
    for j in (-9,6):
        plate(coal,x-12,y+j,24,4)
        for i in (-8,7):
            dot(gold[3],x+i,y+j+2)
    oval(oak[1],x-9,y-15,x+9,y-11,oak[3])


def pool(p):
    box(p[0],0,53,159,68)
    for _ in range(115):
        x,y=rng.randrange(160),rng.randrange(53,69)
        line(rng.choice(p[1:4]),x,y,x+rng.randrange(2,12),y)
    for x in range(0,161,32):
        glow(x,57,p,25)


def shroom(x,y,r,p):
    plate(ivory,x-3,y,6,r+4)
    oval(p[2],x-r,y-r,x+r,y+3,I)
    oval(p[0],x-r+2,y-2,x+r-2,y+3,p[3])
    for u,v in ((-4,-5),(2,-7),(6,-4)):
        oval(p[4],x+u-1,y+v-1,x+u+1,y+v+1)
    glow(x,y,p,25)


def wheel(x,y,r):
    disc(x,y,r,gold)
    for i in range(20):
        a=i*pi/10
        b=a+pi/10
        u,v=x+round((r-5)*cos(a)),y+round((r-5)*sin(a))
        poly((fire[1],I)[i%2],x,y,u,v,x+round((r-5)*cos(b)),y+round((r-5)*sin(b)),edge=gold[1])
        dot(white,u,v)
    disc(x,y,r//2,gold)
    star(x,y,r//2-3)


def bolt(x,y,p):
    line(p[2],x+8,y-15,x-6,y+1,x+4,y-1,x-9,y+16,w=4)
    line(white,x+8,y-15,x-6,y+1,x+4,y-1,x-9,y+16)
    glow(x,y,p,30)


def checks(x,y,w,h,s):
    for j in range(h):
        for i in range(w):
            box((I,silver[3])[(i+j)%2],x+i*s,y+j*s,x+i*s+s-1,y+j*s+s-1)


def road():
    poly(coal[0],58,40,102,40,180,69,-20,69)
    for i in (-1,1):
        for d,c in ((0,I),(3,light[2]),(5,white),(17,coal[3])):
            line(c,80+i*(23-d//3),40,80+i*(90-d),70,w=2)
    for y in (44,50,59):
        line(silver[2],80,y,80,y+(y-38)//4,w=2)


def crowd():
    for y in (16,29,42,55):
        plate(brown,0,y,159,5)
        for x in range(1,160,5):
            orb(rng.choice([coal,oak,rose,ivory]),x,y-rng.randrange(3,8),2,3)


def bulbs():
    for x in range(160):
        y=5+int(12*abs(sin(pi*x/80)))
        dot(I,x,y)
        if x%7==0:
            p=rng.choice([cyan,gold,pink,mint])
            orb(p,x,y+2,2,3)
            glow(x,y+2,p,10)


def scene(n):
    masonry([24,18,30,16,32][slot],[12,9,14,16,11][slot])
    if n==1:  # Oak Barrel Alcove
        for x in (27,80,133):
            arch(x,33,26,brown)
            if x==80:
                torch(x,32)
            else:
                for u,v in ((0,29),(-12,54),(12,54)):
                    barrel(x+u,v)
    elif n==2:  # Emerald Ooze Cistern
        for x,y in ((18,39),(48,26),(113,34),(146,46)):
            pipe(x,-6,x,y)
            plate(silver,x-7,y,14,5)
            line(mint[2],x,y+6,x,57,w=5)
            line(mint[4],x-1,y+6,x-1,57)
        arch(80,46,24)
        for x in range(65,99,6):
            line(coal[2],x,34,x,59,w=3)
        pool(mint)
    elif n==3:  # Torchlit Cobble Tunnel
        for r in (59,46,34,23,13):
            arch(80,56,r,brown,base)
        for x in (12,47,113,148):
            torch(x,30 if x in (12,148) else 50)
    elif n==4:  # Velvet Vault
        disc(80,35,32,gold)
        gear(80,35,22,0)
        jewel(80,35,9,rose)
        for x in (13,147):
            pillar(x,brown)
        for x in (35,125):
            banner(x,4,rose)
            torch(x,59)
    elif n==5:  # Crimson Parlor
        arch(80,33,32,gold,rose[0])
        for x in (58,102):
            plate(gold,x-2,7,4,50)
        for x in range(60,102,10):
            flame(x,25,0)
        plate(gold,55,25,50,5)
        jewel(80,37,9,pink)
        for i in range(3):
            plate(rose,49-i*4,51+i*6,62+i*8,8)
        curtains(fire)
        for x in (32,128):
            torch(x,48)
    elif n==6:  # Chess Gatehouse
        arch(80,41,38,silver)
        for x in range(56,108,8):
            line(coal[3],x,20,x,55,w=3)
            poly(silver[2],x-2,55,x+2,55,x,62)
        for y in (28,43):
            plate(coal,51,y,58,5)
        for x in (23,137):
            banner(x,8,blue)
        checks(0,59,32,2,5)
    elif n==7:  # Moonlit Rampart
        sky(blue)
        oval(white,89,6,117,34)
        oval(blue[0],85,4,109,29)
        glow(104,20,blue,36)
        for x in range(0,160,20):
            plate(coal,x,46,12,16)
        plate(coal,0,57,159,11)
        for x in (16,144):
            jewel(x,36,13,cyan)
    elif n==8:  # Tactical Map Observatory
        sky(cyan)
        for x in (12,148):
            pillar(x)
        plate(gold,32,10,96,49)
        box(jade[0],36,14,124,55)
        for x in range(36,125,8):
            line(jade[1],x,14,x,55)
        for y in range(15,55,8):
            line(jade[1],36,y,124,y)
        line(mint[3],41,47,59,31,79,42,96,23,114,31)
        for x,y in ((59,31),(79,42),(96,23)):
            jewel(x,y,6,mint)
        pipe(24,64,136,64,brown)
    elif n==9:  # Iron Rook Stronghold
        sky(blue)
        for x in (25,135,80):
            y=4 if x==80 else 19
            plate(coal,x-18,y+12,36,60)
            for i in (-16,0,16):
                plate(silver,x+i-5,y,10,15)
            plate(silver,x-23,y+12,46,6)
            arch(x,y+39,14)
            jewel(x,y+41,9,blue)
    elif n==10:  # Grandmaster Hall
        sky(violet)
        for x in (15,45,115,145):
            pillar(x,ivory)
        disc(80,30,26,gold)
        plate(gold,78,10,4,15)
        plate(gold,73,14,14,4)
        poly(ivory[3],70,23,90,23,85,32,90,45,70,45,75,32,edge=I)
        plate(gold,68,43,24,5)
        checks(0,58,20,2,8)
    elif n==11:  # Coolant Pipe Channel
        for y in (5,22,39):
            pipe(-4,y,164,y,silver)
        for x in (28,132):
            pipe(x,-8,x,55,brown)
            gear(x,24,16,1)
        pool(cyan)
    elif n==12:  # Welder Bay
        pipe(0,8,159,8)
        for x,d in ((19,1),(141,-1)):
            for w,c in ((13,I),(10,gold[1]),(5,gold[2])):
                line(c,x,6,x+d*14,31,x+d*43,45,w=w)
            gear(x+d*14,31,12,0)
            for _ in range(26):
                u=x+d*45
                line(rng.choice(gold[2:]),u,46,u+rng.randrange(-17,18),rng.randrange(24,60))
            glow(u,46,gold,27)
        plate(coal,18,56,124,12)
    elif n==13:  # Blueprint Workshop
        plate(oak,25,5,109,51)
        box(blue[1],29,9,130,52)
        for x,y,r in ((57,29,17),(88,35,11),(103,20,7)):
            for a in (r,r-3,3):
                oval(None,x-a,y-a,x+a,y+a,cyan[3])
            line(cyan[2],x-r-4,y,x+r+4,y)
            line(cyan[2],x,y-r-3,x,y+r+3)
        pipe(0,63,159,63,brown)
        for x in (14,135,151):
            gear(x,51,13,1)
    elif n==14:  # Boiler Core
        for x in (10,34,126,150):
            pipe(x,-5,x,69,brown)
        plate(brown,49,-2,62,70)
        disc(80,22,20,gold)
        oval(ivory[3],67,9,93,35,I)
        line(fire[1],80,23,89,14,w=2)
        for x in range(56,106,7):
            plate(coal,x,45,6,22)
            line(fire[3],x+3,48,x+3,64,w=2)
            glow(x,56,fire,16)
    elif n==15:  # Clockwork Engine
        for x in range(10,160,28):
            pipe(x,-8,x,69)
        for x,y,r in ((12,13,20),(35,50,23),(121,12,20),(145,48,25),(80,31,35)):
            gear(x,y,r,1)
            glow(x,y,gold,r)
        jewel(80,31,12,cyan)
    elif n==16:  # Chip Lounge
        curtains(rose)
        plate(oak,18,40,124,26)
        oval(jade[2],9,34,151,65,gold[3])
        for x,h in ((34,5),(48,3),(105,4),(118,7)):
            for k in range(h):
                oval((fire,cyan)[x%3==1][2],x-6,43-k*4,x+6,48-k*4,I)
                dot(white,x-3,46-k*4)
        for x in (72,83):
            die(ivory,x,43)
        bulbs()
    elif n==17:  # Neon Spore Bar
        for y in (23,44):
            for x in range(5,160,12):
                p=rng.choice([mint,pink,violet])
                plate(p,x,y-10,6,10)
                box(p[3],x+2,y-14,x+4,y-10)
            plate(oak,0,y,159,5)
        plate(brown,0,57,159,12)
        for x in (22,80,138):
            shroom(x,37,16,pink)
    elif n==18:  # Roulette Pit
        wheel(80,34,35)
        for x in (19,141):
            pillar(x,brown)
            die(ivory,x-4,29)
    elif n==19:  # Starr Vault
        for x in (17,143):
            pipe(x,-4,x,69,brown)
        plate(gold,32,3,96,63)
        plate(coal,38,9,84,51)
        for x in (47,113):
            for y in (15,33,51):
                orb(mint,x,y,4,4)
        disc(80,34,24,gold)
        star(80,34,17)
    elif n==20:  # Grand Starr Arena
        crowd()
        curtains(rose)
        for x in (43,117):
            wheel(x,39,17)
        disc(80,29,28,pink)
        star(80,29,23)
        bulbs()
    elif n==21:  # Gladiator Tunnel
        arch(80,48,47,brown,fire[0])
        arch(80,53,31,ivory)
        for x in (24,136):
            pillar(x,brown)
            torch(x,38)
        for x in range(60,102,8):
            line(oak[2],x,36,x,67,w=4)
    elif n==22:  # Sandstone Pit
        sky(gold)
        for x in range(0,161,32):
            arch(x,42,19,ivory,brown[1])
        plate(ivory,0,49,159,9)
        box(ivory[2],0,59,159,68)
        for _ in range(90):
            dot(ivory[1],rng.randrange(160),rng.randrange(59,69))
    elif n==23:  # Spotter Archway
        sky(cyan)
        for x in (30,130):
            pillar(x,ivory)
            banner(x,10,fire)
        disc(80,31,24,brown)
        oval(cyan[1],62,13,98,49,I)
        for r in (8,15):
            oval(None,80-r,31-r,80+r,31+r,cyan[3])
        line(white,80,8,80,54)
        line(white,57,31,103,31)
    elif n==24:  # Magma Forge
        for x in (22,80,138):
            arch(x,39,26,brown,fire[1])
            for i in (-10,0,10):
                flame(x+i,47,0)
            for i in range(-15,16,6):
                line(I,x+i,28,x+i,58,w=3)
        pool(fire)
    elif n==25:  # Overdrive Colosseum
        crowd()
        for x in (15,145):
            pillar(x,ivory)
            torch(x,28)
        for x in (41,119):
            banner(x,5,fire)
        disc(80,31,26,gold)
        bolt(80,31,fire)
        pool(fire)
    elif n==26:  # Mirror Tent
        for x in (25,80,135):
            arch(x,30,24,gold,violet[1])
            for d in (-4,4):
                line(violet[3],x-13,46+d,x+13,20+d,w=3)
        bulbs()
    elif n==27:  # Mushroom Midway
        sky(violet)
        for x in range(6,160,20):
            shroom(x,rng.randrange(28,48),rng.randrange(10,18),rng.choice([pink,mint,cyan]))
        bulbs()
    elif n==28:  # Juggler Stage
        curtains(violet)
        for i in range(7):
            x=35+i*15
            y=15+(i-3)**2*4
            flame(x,y,i%2)
            orb(gold,x,y,5,5)
            glow(x,y,fire)
        plate(brown,22,58,116,10)
    elif n==29:  # Ringmaster Big Top
        for x in range(-160,320,30):
            poly((rose[1],ivory[2])[x//30%2],80,-12,x,67,x+30,67,edge=I)
        curtains(rose)
        for x,y in ((42,52),(102,52),(72,40)):
            plate(fire,x-9,y,34,28)
            plate(gold,x-10,y,36,5)
            star(x+8,y+13,7)
        bulbs()
    elif n==30:  # Chaos Wheel Theater
        sky(pink)
        wheel(80,32,36)
        for i in range(10):
            t=i*pi/5
            die((pink,cyan)[i%2],76+round(30*cos(t)),28+round(30*sin(t)))
        curtains(violet)
        bulbs()
    elif 31<=n<=35:
        sky(light)
        if n==31:  # Pit Lane
            for x in range(0,160,40):
                plate(coal,x,14,39,43)
                for y in range(23,54,5):
                    line(silver[1],x+4,y,x+35,y)
                line(pink[3],x+3,18,x+36,18,w=2)
                glow(x+20,18,pink)
        elif n==32:  # Sprint Straight
            for x in (22,138):
                pillar(x)
            checks(12,9,23,3,6)
        elif n==33:  # Nitro Tunnel
            for r in (75,58,44,32,22):
                arch(80,64,r,coal,blue[0])
                oval(None,80-r+3,67-r,80+r-3,61+r,cyan[3])
        elif n==34:  # Slipstream Overpass
            for x in (28,128):
                plate(coal,x,12,10,55)
            for d,c in enumerate((I,mint[3],coal[2],coal[1],I)):
                line(c,0,31+d*3,159,2+d*3,w=3)
        else:  # Hyper-Volt Finish
            crowd()
            checks(0,5,32,3,5)
            for x in (23,137,80):
                disc(x,26,20,cyan)
                bolt(x,26,pink)
        road()
    elif n==36:  # Null Void Bridge
        sky(violet)
        disc(80,25,23,violet)
        oval(I,62,7,98,43)
        glow(80,26,violet,39)
        for x in range(0,160,20):
            plate(coal,x,54,20,10)
            jewel(x,52,7,violet)
    elif n==37:  # Firewall Corridor
        for x in (13,39,65,95,121,147):
            pipe(x,-5,x,65)
            y=rng.randrange(9,34)
            line(fire[2],x,y,x,57,w=4)
            line(gold[3],x,y,x,57)
            glow(x,y+9,fire)
        pool(fire)
    elif n==38:  # Obsidian Gate
        arch(80,44,42,coal)
        for x in (49,65,81,97):
            plate(coal,x,24,15,45)
        for x in (18,142):
            pillar(x)
            jewel(x,32,24,blue)
        jewel(80,38,16,blue)
    elif n==39:  # System Overseer
        for i in range(6):
            for x,d in ((0,1),(159,-1)):
                y=5+i*10
                line(cyan[1],x,y,x+d*(25+i*4),y,80,33,w=2)
                orb(cyan,x+d*(25+i*4),y,3,3)
        disc(80,33,32,cyan)
        poly(cyan[3],58,33,71,22,89,22,102,33,89,44,71,44,edge=I)
        orb(blue,80,33,10,11)
        jewel(80,33,8,cyan)
    else:  # Sovereign Throne
        sky(violet)
        for x in (14,40,120,146):
            pillar(x)
            jewel(x,25,16,violet)
        for x in range(60,104,10):
            jewel(x,25,24-abs(x-80)//2,gold)
        plate(gold,58,20,44,44)
        plate(violet,63,24,34,36)
        for x in (55,95):
            plate(gold,x,43,10,21)
        for i in range(3):
            plate(coal,51-i*9,55+i*5,58+i*18,6)
        jewel(80,33,12,gold)


def floor(act):
    # Reuse the campaign's native-resolution ornamental borders.
    ref=Image.open(HERE.parent/f'world_{WORLDS[act]}.png').convert('RGB')
    shade=mix(base,I,.44)
    box(shade,0,69,159,239)
    seam=mix(shade,I,.29)
    edge=mix(shade,light[2],.085)
    y=69
    row=0
    while y<240:
        h=min(24,7+row+slot)
        w=[26,17,36,22,30][slot]
        for x in range(-w+(row%2)*w//2,160,w):
            c=mix(shade,base,rng.choice([.08,.22,.33]))
            box(c,x,y,x+w-1,y+h-1,seam)
            line(edge,x+1,y+h-2,x+1,y+1,x+w-2,y+1)
            if act in (2,6,7):
                dot(edge,x+3,y+3)
            if slot==3:
                line(edge,x+2,y+h-2,x+w-3,y+2)
        y+=h
        row+=1
    if act in (3,5) or slot==4:
        for i in range(-5,7):
            for d in (-1,1):
                line(edge,i*25,69,i*25+d*95,239)
    for _ in range(680):
        dot(rng.choice((edge,seam)),rng.randrange(160),rng.randrange(72,240))
    width=13+slot
    for side in (0,1):
        left=side*(240-2*width)
        top=slot*31+side*17
        band=ref.crop((left,top,left+2*width,top+171))
        band=Image.blend(band,Image.new('RGB',band.size,I),.43)
        art.paste(band,(-width if not side else 160-width,69))
    # Foreshortened landing beneath the combatants.
    for y in range(70,83):
        line(mix(base,I,(y-70)/18),0,y,159,y)
    for x in range(-10,180,16+slot*3):
        line(seam,x,70,x+(x-80)//8,82)
    for y in (73,78):
        line(edge,0,y,159,y)
    plate((brown,coal,coal,brown,brown,rose,coal,coal)[act],-1,79,161,5)
    line(light[2],0,69,159,69)
    for x in (9,150):
        jewel(x,80,7,light)


def generate():
    global rng,art,base,slot,light,lights
    sheet=Image.new('RGB',(8*164,5*244),I)
    rows=['export const BATTLE_BGS = [']
    for n in range(1,41):
        act,slot=divmod(n-1,5)
        rng=Random(1700+n)
        base=BASE[act]
        light=LIGHTS[act][slot]
        lights=[]
        art=canvas((160,240),I)
        scene(n)
        floor(act)
        illuminate()
        frame=art.convert('RGB')
        frame.save(HERE/f'bg_{n:02}.png')
        sheet.paste(frame,(164*act+2,244*slot+2))
        rows.append(f"  {{ index: {n}, url: 'assets/pixel/bgs/bg_{n:02}.png?v=1', "
                    f"act: {act+1}, slot: {slot+1}, tileRow: {2*act+int(slot>=3)}, "
                    f"fxKind: '{FX[n-1]}', fxColor: '{light[3]}', accent: '{light[2]}', "
                    f"boardFrame: '{mix(base,light[3],.65)}', boardBg: '{mix(base,I,.66)}' }},")
    sheet.save(HERE.parent/'bgs_40_contact_sheet.png')
    (HERE/'bgs_manifest.js').write_text('\n'.join(rows+ ['];','']),encoding='utf-8')


if __name__=='__main__':
    generate()
