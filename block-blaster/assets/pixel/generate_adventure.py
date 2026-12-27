"""Regenerate adventure art with Python and Pillow."""
from random import Random
from math import sin, cos, pi
from PIL import Image, ImageDraw
from generate_friends import (ROOT, canvas, box, poly, line, oval, spark, dot, rim,
    ramp, gold, silver, cyan, blue, pink, jade, mint, rose, fire, violet, coal,
    ivory, brown, oak, white, dark)

I = '#0c0912'
leaf = ramp('173023 426423 80ad29 c4e449 f6ff92')
monsters = 'rat slime goblin skeleton mimic myconid beholder orc imp wraith wyrm golem'.split()
props = 'torch gear steam ember rune shadow chest quest'.split()
worlds = 'cellar foundry colosseum citadel'.split()


def orb(p,x,y,a,b):
    oval(p[1],x-a,y-b,x+a,y+b,I)
    oval(p[2],x-a+1,y-b+1,x+a-1,y+b-2)
    if a>2 and b>2:
        oval(p[3],x-a+2,y-b+1,x,y-1)
        dot(p[4],x-a+3,y-b+2)


def plate(p,x,y,w,h):
    box(p[1],x,y,x+w,y+h,I)
    box(p[2],x+1,y+1,x+w-2,y+h-2)
    line(p[3],x+1,y+h-2,x+1,y+1,x+w-2,y+1)
    dot(p[4],x+2,y+1)


def eye(p,x,y,r=3):
    oval(I,x-r,y-r,x+r,y+r)
    oval(p[3],x-r+1,y-r+1,x+r-1,y+r-1)
    line(p[0],x,y-r+2,x,y+r-1)
    dot(white,x-1,y-1)


def die(p,x,y):
    plate(p,x,y,7,7)
    box(p[3],x+1,y+1,x+5,y+5)
    for k in (1,3,5):
        dot(I,x+k,y+k)
    dot(white,x+2,y+1)


def spike(x,y,u,v):
    poly(ivory[2],x-2,y,u,v,x+2,y)
    line(white,x,y,u,v)


def chest(x,y,f):
    plate(oak,x,y,32,14)
    for j in (4,8,11):
        line(oak[1],x+1,y+j,x+30,y+j)
    for j in (2,25):
        plate(gold,x+j,y,5,14)
        for k in (3,10):
            dot(gold[4],x+j+2,y+k)
    plate(gold,x,y,32,3)
    plate(gold,x+13,y,6,7)
    box(I,x+15,y+2,x+16,y+5)
    t=y-11-f
    plate(oak,x,t,32,10)
    for j in (2,25):
        plate(gold,x+j,t,5,10)
    plate(gold,x,t+8,32,3)


def monster(name,f):
    a=canvas((48,48))
    y=20-f*2
    if name=='rat':
        tail=(32,36,41,37,44,32,44,18,40,13+f*5,35,13+f*5)
        line(I,*tail,w=4)
        line(rose[3],*tail,w=2)
        orb(brown,28,29,12,10)
        for j in range(3):
            poly(brown[2],23+j*4,24,25+j*4,16+j,27+j*4,23)
        orb(brown,31,37,7,4)
        orb(rose,27,40,5,2)
        orb(brown,17,y+5,12,10)
        orb(brown,22,y-3,7,7)
        orb(rose,22,y-3,4,4)
        poly(ivory[2],3,y+10,9,y+5,19,y+10,12,y+14,4,y+13)
        orb(coal,4,y+10,2,2)
        eye(fire,12,y+4,4)
        oval(fire[1],10,y+2,14,y+6)
        dot(white,11,y+3)
        line(I,8,y-1,15,y+2,w=2)
        for k in (-2,2):
            line(silver[3],9,y+10,2,y+11+k)
        box(white,9,y+14,11,y+17)
        die(ivory,14,34-f)
        orb(rose,23,35-f,3,2)
    elif name=='slime':
        t=10+3*f
        w=5-2*f
        for c,d in [(jade[0],0),(jade[2],1),(mint[3],2),(jade[3],4),(jade[2],6)]:
            box(c,w+d,t+d,46-w-d,41-d)
        poly(jade[3],w+3,36,39-w,16,43-w,30,19,38)
        for x,j,p in [(10,29,pink),(26,33,blue),(29,15,fire)]:
            plate(p,x,j+f,5,5)
        for x,j in [(18,17),(21,34),(34,29)]:
            orb(gold,x+f,j-f,3,3)
        line(white,w+3,t+9,w+3,t+3,w+12,t+3,w=2)
        for x in (16,30):
            oval(I,x-2,21+f,x+2,27+f)
            dot(white,x-1,22+f)
        line(I,20,27+f,22,29+f,25,29+f,27,27+f)
        spark(36,t+3,mint)
    elif name=='mimic':
        chest(8,28,6+f*4)
        box(I,9,y+2,39,28)
        for x in range(12,39,5):
            spike(x,28,x,25)
            spike(x,22-4*f,x,25-4*f)
        for x in (17,31):
            eye(gold,x,14-4*f,4)
        tongue=(24,25,24,31,29,36,37,36-f*3,42,30-f*3)
        for c,w in [(I,8),(violet[1],6),(violet[3],3)]:
            line(c,*tongue,w=w)
        spark(7,11-f*4,gold)
    elif name=='myconid':
        for s in (-1,1):
            orb(violet,24+s*6,39,5,3)
            orb(mint,24+s*11,32-f*3,4,5)
        orb(mint,24,y+9,10,11)
        orb(violet,24,y-5,16,12)
        orb(violet,24,y,19,6)
        oval(violet[2],9,y-7,39,y+1)
        for x,j,r in [(13,-5,3),(22,-12,4),(34,-6,3),(25,-4,2)]:
            orb(cyan,x,y+j,r,r)
        line(mint[3],10,y+3,20,y+5,30,y+5,39,y+3,w=2)
        for x in (19,29):
            eye(blue,x,y+10)
        line(I,22,y+13,24,y+14,26,y+13)
        for x,j in [(5,11),(39,7),(43,30),(6,36)]:
            spark(x,j-3*f,mint)
    elif name=='beholder':
        for x,j in [(5,17),(15,8),(31,7),(42,17)]:
            u=x+(2 if x<24 else -2)*f
            path=(24,25,x,23,u,j-f*2)
            line(I,*path,w=6)
            line(violet[2],*path,w=4)
            eye(gold,u,j-f*2,4)
        orb(violet,24,y+7,16,15)
        oval(I,14,y+9,34,y+19)
        for x in (17,22,27,31):
            spike(x,y+11,x,y+15+f)
        eye(gold,24,y+2,11)
        oval(fire[3],18,y-5,30,y+9)
        poly(I,24+f,y-5,27+f,y+2,24+f,y+9,21+f,y+2)
        spark(20,y-3,gold)
    elif name=='wraith':
        for s in (-1,1):
            for k in (0,7):
                x=24+s*(10-k)
                poly(violet[1],24,24,x+s*9,30,x+s*6,38,x+s*9,43-f*4,x,40,24,33)
                line(violet[3],x,31,x+s*5,36,x+s*4,39-f*3)
        poly(coal[0],5,39,13,y+1,24,y-14,35,y,43,39,32,34,28,44,23,38,16,43,17,33)
        poly(violet[1],8,y+5,13,y-8,25,y-15,35,y-9,40,y+6,25,y+15,edge=I)
        poly(I,11,y+5,16,y-4,24,y-9,34,y-3,37,y+5,25,y+13)
        line(violet[3],10,y,14,y-8,25,y-14)
        for s in (-1,1):
            line(cyan[2],24+s*4,y+5,24+s*10,y+2,24+s*11,y-3-f*3,w=3)
            line(white,24+s*3,y+5,24+s*9,y+2,w=2)
        orb(cyan,24,y+14,3,3)
    elif name=='golem':
        for s in (-1,1):
            x=24+s*8
            plate(coal,x-6,32,11,10)
            plate(silver,x-6,37,11,5)
        plate(coal,11,y-4,26,20)
        plate(silver,15,y-14,18,14)
        box(I,17,y-9,31,y-5)
        for s in (-1,1):
            x=24+s*16
            line(cyan[3],24+s*2,y-7,24+s*6,y-7,w=2)
            plate(silver,x-6,y-3,12,11)
            plate(coal,x-6,y+7,12,11)
            for k in (-4,0,4):
                plate(silver,x+k-1,y+11,3,6)
                dot(white,x+k,y)
        orb(blue,24,y+6,8,8)
        line(cyan[4-f],24,y,29,y+6,24,y+12,19,y+6,24,y,w=2)
        spark(24,y+6,cyan,2+f)
    else:
        fighter(name,y,f)
    return rim(a,I)


def fighter(n,y,f):
    p=dict(goblin=leaf,orc=jade,skeleton=ivory,imp=fire,wyrm=fire)[n]
    if n in ('imp','wyrm'):
        for s in (-1,1):
            x=24+s*20
            t=y-7+f*6
            poly(fire[0],24,33,x,t,x,33,x-6*s,29,x-9*s,34,edge=I)
            line(fire[2],24,31,x,t,x-s*4,28,w=2)
        line(fire[2],25,35,38,40,44,36-f*3,w=3)
        poly(fire[3],40,31,44,34,45,29,45,37,41,37)
    for s in (-1,1):
        orb(p if p==fire else oak,24+6*s,39,5,3)
    orb(p if p==fire else brown,24,y+10,11,10)
    if n=='wyrm':
        orb(gold,23,y+10,6,9)
        for j in (6,10,14):
            line(gold[1],19,y+j,27,y+j)
        for j in (0,5,10):
            spike(29+j//2,y+j,38,y+j-4)
    elif n=='skeleton':
        for j in (6,10,14):
            line(ivory[3],18,y+j,29,y+j,w=2)
    else:
        plate(oak,15,y+11,18,4)
        plate(gold,22,y+11,5,4)
    if n in ('orc','goblin'):
        for s in (-1,1):
            x=24+s*21
            poly(p[2],24,y,x,y-9,x-s*4,y+2,24,y+6,edge=I)
            line(p[1],x-s*2,y-6,x-s*6,y)
    if p==fire:
        for s in (-1,1):
            spike(24+8*s,y-6,24+13*s,y-15)
    orb(p,24,y-2,12,10)
    if n=='goblin':
        line(fire[1],14,y-7,5,y-12,9,y-15,w=4)
        plate(fire,12,y-11,24,5)
    if n=='skeleton':
        orb(silver,24,y-8,13,7)
        plate(silver,10,y-8,28,4)
        line(I,26,y-14,22,y-11,25,y-10,23,y-7)
        plate(ivory,17,y+4+f,14,5)
        for x in range(20,30,3):
            line(I,x,y+5+f,x,y+7+f)
    for s in (-1,1):
        x=24+s*6
        eye(cyan if n=='skeleton' else gold,x,y,4 if n=='skeleton' else 3)
        line(I,x+s*4,y-4,x-s*3,y-1,w=2)
    if n=='wyrm':
        orb(fire,17,y+6,10,5)
        line(I,8,y+7,22,y+8)
        for x in (11,18):
            spike(x,y+7,x,y+10)
        dot(I,11,y+4)
        for x,j in [(4,3),(8,13),(4,9)]:
            spark(x,j+y-f*3,fire,1+f)
        return
    if n!="skeleton":
        poly(I,16,y+3,23,y+5,32,y+3,27,y+7,21,y+7)
        for x in (19,29):
            if n=="orc":
                spike(x,y+7,x,y+1)
            else:
                spike(x,y+4,x,y+6)
    if n=='imp':
        for s in (-1,1):
            orb(p,24+s*13,y+10,4,3)
            die(blue if s<0 else gold,20+s*17,4+4*(1+s*(1-2*f)))
        return
    if n=="orc":
        line(fire[1],28,y-8,26,y-4,30,y+1,32,y+4,w=2)
        orb(silver,35,y+9,9,7)
        for x in (32,38,42):
            spike(x,y+6,x+2,y)
        line(oak[3],5,y-4,13,39,w=3)
        poly(cyan[2],2,y-12,9,y-8,14,y-11,12,y+1,6,y-2,2,y+2)
        line(white,2,y-12,2,y+2)
        spark(6,y-6,cyan)
    else:
        poly(silver[3],4,y-7,10,y+1,11,y+10,6,y+9,edge=I)
        line(white,5,y-4,7,y+7)
        plate(gold,3,y+8,10,3)
        spark(5,y-4,gold,1+f)
        if n=='skeleton':
            for q,r in [(oak,10),(silver,8),(oak,6),(gold,3)]:
                orb(q,35,y+11,r,r)
        else:
            orb(gold,36,y+13,7,7)
            plate(oak,32,y+6,8,3)
            line(gold[4],36,y+11,36,y+16,w=2)
    orb(p,10,y+13,4,3)


def gear(x,y,r,f):
    for i in range(10):
        t=(i+f*.5)*pi/5
        u,v=round(r*cos(t)),round(r*sin(t))
        line(gold[1],x,y,x+u,y+v,w=max(3,r//3))
        line(gold[3],x,y,x+u,y+v,w=max(1,r//6))
    for k,c in [(.8,gold[1]),(.7,gold[3]),(.56,oak[2]),(.42,coal[0]),(.25,gold[2]),(.12,I)]:
        a=int(r*k)
        oval(c,x-a,y-a,x+a,y+a)


def flame(x,y,f):
    for r,c in [(6,fire[1]),(4,fire[3]),(2,gold[4])]:
        poly(c,x-r,y-4,x-r+2,y-10,x-1,y-7,x+3-f*6,y-2*r-5,
             x+r,y-5,x+r-1,y-1,x,y+1,x-r+1,y-1)


def prop(n,f):
    a=canvas((24,24))
    if n=='torch':
        plate(oak,10,13,4,8)
        flame(12,18,f)
        plate(gold,6,16,12,3)
    elif n=='gear':
        gear(12,12,9,f)
    elif n=='steam':
        for x,y,r in [(12,18,2),(14,14,4),(8,10,5),(15,8,4)]:
            oval(silver[3],x-r,y-r-f*2,x+r,y+r-f*2)
            line(white,x-r+1,y-f*2,x,y-r+1-f*2,x+2,y-r+1-f*2)
    elif n=='ember':
        for x,y in [(5,16),(15,8),(11,19),(19,15),(9,6)]:
            spark(x+f,y-f*3,fire,2)
    elif n=='rune':
        for w,c in [(5,blue[1]),(2,cyan[2+f])]:
            line(c,12,4,20,12,12,20,4,12,12,4,w=w)
            line(c,12,3,12,21,w=w)
        spark(12,12,cyan,3)
    elif n=='shadow':
        for x in (7,13,18):
            line(violet[1],12,20,x,14,x-3+6*f,9,x,4,w=4)
            line(violet[3],12,19,x,14,x-3+6*f,9)
    elif n=='chest':
        src=canvas((40,32))
        chest(3,14,0)
        a=canvas((24,24))
        a.alpha_composite(src.resize((22,18),0),(1,4))
        spark(6+11*f,5,gold)
    else:
        poly(gold[2],12,2,15,8,22,10,17,15,18,21,12,18,5,21,7,14,2,9,9,8)
        box(I,11,6,13,13)
        box(I,11,15,13,17)
        spark(5+13*f,6,gold)
    return rim(a,I)


def world(i):
    rng=Random(i)
    floor,stone,light,trim = [
        ramp('291722 43232a 583133 784039'),
        ramp('141523 242432 32313c 474451'),
        ramp('45212a 663133 834334 a95f40'),
        ramp('0c0b21 171631 212048 373064')][i]
    a=canvas((240,360),floor)
    for y in range(0,360,18):
        for x in range(-36+(y//18%2)*18,240,36):
            c=rng.choice([stone,stone,stone,light])
            box(c,x+1,y+1,x+35,y+17)
            line(light,x+1,y+14,x+1,y+1,x+33,y+1)
            for _ in range(8):
                dot(rng.choice([stone,light]),x+rng.randrange(2,34),y+rng.randrange(2,16))
            if rng.randrange(5)==0:
                line(floor,x+7,y,x+12,y+4,x+10,y+6)
            if i==1:
                for j in (3,32):
                    dot(trim,x+j,y+3)
    for s in (0,1):
        x=17 if not s else 222
        d=1-2*s
        box(I,x-17,0,x+17,359)
        for y in range(-32,360,32):
            plate([dark,coal,brown,coal][i],x-16,y,32,31)
            for j in (0,15):
                line(floor,x-14,y+j,x+14,y+j)
        if i==1:
            for j in (-9,8):
                plate(oak,x+j-4,-2,8,365)
                for y in range(0,360,44):
                    plate(gold,x+j-6,y,12,6)
        for y in range(-96+45*s,385,120):
            if i in (0,2):
                if i==2:
                    plate(ivory,x-11,y,22,93)
                    for k in (-6,0,6):
                        line(ivory[1],x+k,y+7,x+k,y+87,w=2)
                    for j in (0,86):
                        plate(ivory,x-16,y+j,32,8)
                b=x+5*d
                poly(fire[0],b-10,y,b+10,y,b+10,y+35,b,y+46,b-10,y+35)
                poly(fire[1],b-8,y,b+5,y,b+6,y+34,b,y+41,b-8,y+34)
                line(gold[2],b-9,y+33,b,y+43,b+9,y+33,w=2)
                line(gold[3],b,y+10,b+5,y+20,b,y+30,b-5,y+20,b,y+10,w=2)
                plate(gold,b-14,y,28,4)
                if i==0:
                    u=x+6*d
                    orb(oak,u,y+91,16,21)
                    for k in range(-10,14,5):
                        line(oak[1],u+k,y+74,u+k,y+109)
                    for j in (79,99):
                        plate(coal,u-16,y+j,32,5)
                        for k in (-10,0,10):
                            dot(gold[3],u+k,y+j+2)
                    oval(oak[3],u-13,y+68,u+13,y+78,I)
                    oval(oak[1],u-10,y+70,u+10,y+76)
                u=x+12*d
                v=y+60
                if i==2:
                    plate(coal,u-4,v,8,22)
                    plate(gold,u-10,v+17,20,5)
                for j in (-4,4,0):
                    flame(u+j,v-abs(j),s)
                plate(gold,u-10,v,20,5)
            elif i==1:
                gear(x+7*d,y+19,23,s)
                gear(x-5*d,y+52,15,1-s)
                u=x+6*d
                v=y+92
                plate(coal,u-15,v-18,30,36)
                for k in range(-10,11,5):
                    plate(cyan if s else fire,u+k-1,v-12,3,24)
            else:
                u=x+8*d
                v=y+69
                line(blue[1],u,v,u+22*d,v,u+34*d,v-12,u+34*d,v-34,u+46*d,v-34)
                spark(u+34*d,v-12,cyan)
                poly(I,x-12,y+80,x-12,y+11,x,y-6,x+12,y+11,x+12,y+80)
                poly(coal[1],x,y,x+10,y+12,x+10,y+76,x,y+70)
                line(violet[1],x-10,y+75,x-10,y+12,x,y)
                for j in (-11,10,0):
                    h=37-abs(j)*2
                    b=u+j
                    poly(blue[1],b-6,v,b-6,v-h+8,b,v-h,b+6,v-h+8,b+5,v,edge=I)
                    poly(blue[2],b,v-h,b+5,v-h+8,b,v+2,b-5,v-h+8)
                    line(cyan[3],b-5,v-h+8,b,v-h,b,v-7)
                for j in range(4):
                    line(violet[1],x-16,v+j*4,x+4,v-4+j*4,x+23,v+4+j*4,x+32,v+j*4)
            # Quantized pools of light keep the central route subdued.
            tint=['#ff7320','#28edff' if s else '#ff9123','#ffad32','#2c88ff'][i]
            glow=Image.new('RGB',(1,1),tint).getpixel((0,0))
            for py in range(max(0,v-48),min(360,v+48)):
                for px in range(max(0,u-50),min(240,u+50)):
                    r=((px-u)**2+(py-v+7)**2)**.5
                    k=max(0,int((48-r)/6+((px+py)%2)*.6))
                    if k:
                        a.putpixel((px,py),tuple(min(255,c+g*k//26) for c,g in zip(a.getpixel((px,py)),glow)))
    for x in range(240):
        for y in range(360):
            depth=min(x,239-x)
            q=min(10,4+depth//4+((x+y)%2))
            if q<10:
                a.putpixel((x,y),tuple(c*q//10 for c in a.getpixel((x,y))[:3]))
    return a.convert('RGB')


def generate():
    sheet=Image.new('RGB',(1000,940),I)
    pen=ImageDraw.Draw(sheet)
    def save(a,name,size):
        path=ROOT/(name+'.png')
        a.save(path,optimize=True)
        with Image.open(path) as check:
            assert check.size==size
            check.verify()

    for i,n in enumerate(monsters):
        strip=Image.new('RGBA',(96,48))
        for f in range(2):
            a=monster(n,f)
            strip.paste(a,(48*f,0))
            if not f:
                save(a,'mon_'+n,(48,48))
        save(strip,'mon_'+n+'_anim',(96,48))
        x,y=i%4*248+8,i//4*124+6
        pen.rectangle((x,y,x+239,y+119),'#29233e')
        pen.text((x+10,y+5),n.upper(),gold[3])
        a=strip.resize((192,96),0)
        sheet.paste(a,(x+24,y+20),a)
    for i,n in enumerate(worlds):
        a=world(i)
        save(a,f'world_{i+1}_{n}',(240,360))
        x=i*248+8
        pen.text((x,389),n.upper(),gold[3])
        sheet.paste(a,(x,408))
    atlas=Image.new('RGBA',(48,192))
    for i,n in enumerate(props):
        x,y=i%4*248+8,i//4*78+780
        pen.rectangle((x,y,x+239,y+72),'#29233e')
        pen.text((x+8,y+29),n.upper(),gold[3])
        for f in range(2):
            a=prop(n,f)
            atlas.paste(a,(24*f,24*i))
            a=a.resize((72,72),0)
            sheet.paste(a,(x+82+72*f,y),a)
    save(atlas,'world_props_24',atlas.size)
    save(sheet,'monsters_contact_sheet',sheet.size)


if __name__=='__main__':
    generate()
