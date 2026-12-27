"""Draw the first ten adventurers at native resolution. Requires Pillow."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFilter,ImageFont
OUT=Path(__file__).resolve().parent
names='paladin wizard rogue ranger barbarian cleric bard necromancer monk artificer'.split()
titles='Sun Paladin|Astral Wizard|Shadow Rogue|Sylvan Ranger|Frost Barbarian|Dawn Cleric|Crimson Bard|Soul Necromancer|Dragon Monk|Brass Artificer'.split('|')
K='#0c0916'
W='#fffde4'
def colors(s):return tuple('#'+v for v in s.split())
gold=colors('a24a22 ffaf20 fff272')
steel=colors('414367 91b4d7 e1faff')
red=colors('650f39 d51e40 ff6242')
blue=colors('21184d 433397 8971ff')
teal=colors('102138 125066 22b6ac')
green=colors('133639 267445 8bdf42')
wood=colors('522238 a64a24 f6933d')
violet=colors('1b122f 422659 9761cc')
bone=colors('726080 dfbd95 fff1cf')
cyan=colors('1765ae 19dffc a0ffff')
lime=colors('00796b 21ff99 cfff84')
skin=colors('ab4540 f28b59 ffd198')
cloth=[steel,blue,teal,green,wood,red,red,violet,gold,wood]
def blank():return Image.new('RGBA',(64,64))
def ink(a):
    b=Image.new('RGBA',a.size,K)
    b.putalpha(a.getchannel('A').filter(ImageFilter.MaxFilter(3)))
    b.alpha_composite(a)
    return b
class Pen:
    def __init__(self):
        self.a=blank()
        self.d=ImageDraw.Draw(self.a)
    def p(self,c,*xy):self.d.polygon(xy,c)
    def l(self,c,*xy,w=1):self.d.line(xy,c,w)
    def r(self,c,*xy):self.d.rectangle(xy,c)
    def o(self,c,x,y,u,v=None):
        v=v or u
        self.d.ellipse((x-u,y-v,x+u,y+v),c)
    def gem(self,x,y,n,pal):
        a,b,c=pal
        self.o(a,x,y,n)
        self.o(b,x,y-1,n-1)
        self.l(c,x-n+1,y,x-1,y-n+1,x+1,y-n+1)
        self.r(W,x-1,y-1,x,y-1)
    def star(self,x,y,n,c):
        self.p(c,x,y-n,x+1,y-1,x+n,y,x+1,y+1,x,y+n,x-1,y+1,x-n,y,x-1,y-1)
        self.l(W,x,y-n//2,x,y+n//2)
def paint(z):return z.p,z.l,z.r,z.o,z.gem,z.star
def adventurer(i,j):
    z=Pen()
    p,l,r,o,g,s=paint(z)
    a,b,c=cloth[i]
    A,B,C=gold
    h,m,f=skin if i not in (5,8,9) else colors('702536 c15a39 ffaa62')
    # Mantle, lapels and clasp
    u,v,t=red if i in (0,2,8) else cloth[i]
    p(u,6,56,13,39,23,34,40,36,49,54,46,57,15,57)
    p(v,7,54,14,39,23,36,14,49,11,55)
    p(a,13,56,16,42,26,37,39,38,46,56)
    p(b,20,55,24,41,37,40,42,55)
    p(c,33,55,37,44,40,54)
    for x in (22,41):
        l(K,x,40,32,56,w=4);l(B,x,40,32,56,w=2)
    if i==9:
        r(wood[0],21,46,41,56);r(wood[1],23,47,39,55)
        for x in (25,31,37):r(B,x,48,x+1,49)
        r(K,26,52,36,55);l(steel[1],28,54,34,54)
    if i in (2,8):
        p(red[0],25,38,12,39,3,33,6,40,2,43,14,46,26,42)
        l(red[2],6,38,13,41,21,41,w=2)
    if i==8:
        p(red[1],21,22,10,19,3,12,5,21,17,26,4,27,1,33,13,30)
        l(red[2],5,17,11,22,19,23,w=2)
    # Hair or cowl
    hair=[steel,steel,teal,green,wood,gold,wood,violet,wood,wood][i]
    d,e,k=hair
    o(d,28,27,17,16)
    if i in (5,6):
        for x,y in [(15,32),(13,38),(11,44),(40,35),(42,41)]:
            o(d,x,y,5);o(e,x,y-1,4);l(k,x-3,y,x,y-4,w=2)
    if i in (2,3,7):
        p(d,9,38,12,20,8,13,22,14,31,9,43,17,46,31,43,44,35,41,19,45,11,49,13,40)
        p(e,11,35,15,21,11,15,24,16,31,11,41,17,45,27,34,21,20,30,15,40)
        l(k,14,30,18,21,30,13,35,15,w=2)
        p(d,17,34,23,25,34,19,44,26,44,36,36,43,24,42)
    if i==8:
        d,e,k=colors('251327 4c243a 914044')
        o(d,28,21,16,10);o(d,22,10,8,5);o(e,21,9,6,3)
        l(k,17,9,20,7,23,7,w=2);l(B,17,14,26,13,w=2)
        p(e,14,21,18,16,31,13,39,16,29,16,22,20)
        l(k,16,19,23,16)
    if i in (4,9):
        p(d,12,36,7,31,11,29,6,23,12,23,8,14,17,16,17,8,24,13,32,5,32,12,42,8,40,15,47,15,43,21,45,26,22,32)
        p(e,11,26,16,24,12,17,21,20,20,12,25,16,30,9,29,16,39,12,36,18,44,17,38,23,22,24,15,31)
        l(k,16,20,21,22,28,16,w=2);l(k,32,17,37,14)
    if i not in (0,2,7):
        o(h,31,31,13,12);o(m,32,30,12,11);o(f,34,30,10,10)
        o(m,20,32,4);o(h,20,32,2)
        if i==3:
            p(h,22,32,8,26,14,36,21,38);p(f,20,32,10,28,16,34);g(17,36,2,gold)
        if i in (5,6,9,4):
            p(d,17,29,20,18,39,17,42,22,35,21,27,27,28,23,22,29,21,35)
            l(e,20,26,25,20,34,19,w=3)
        l(h,34,35,36,35);l(W,35,34,36,34)
        for x in (25,40):l(m,x-2,35,x+1,35)
        if i in (5,6,9) or j==3:
            p('#831e39',30,37,39,36,36,40,33,40);l(W,31,37,37,37)
        else:l('#622135',32,38,37,37)
    if i==0:
        o(steel[1],29,26,16,15);o(steel[2],32,23,12,11)
        p(red[0],27,16,19,12,13,15,13,21,5,26,8,18,6,19,10,9,19,5,28,7,32,13)
        p(red[1],28,12,19,9,12,12,8,21,10,11,19,6,26,7)
        l(red[2],12,10,19,7,24,8,w=2)
        p(A,23,13,30,10,35,14,37,26,30,25)
        p(B,27,13,31,12,35,24,32,24);l(C,30,12,34,23,w=2)
        p(K,17,25,45,24,44,36,35,44,20,38)
        p(steel[0],15,25,22,26,24,39,17,36)
        g(18,30,3,gold)
    if i in (2,7):o(K,32,32,12,10)
    intense=i in (0,2,3,4,7,8)
    for x,q in [(28,1),(40,-1)]:
        col=lime if i==7 else cyan if i in (0,4) else gold if i==2 else teal
        if j==2 or (i==6 and x==40) or j==3 and i not in (0,7):
            l(W if i in (0,2,7) else K,x-3,32,x,30,x+2,31,w=2);continue
        if i in (0,2,7):
            p(col[1],x-3,29-q,x+3,29+q,x+1,33,x-1,33)
            l(W,x-1,30,x+1,31,w=2)
        else:
            r(W,x-3,29,x+2,33);r(K,x-1,28,x+2,33)
            l(col[1],x,33,x+1,33);r(W,x,29,x+1,30)
            l(K,x-3,28,x+2,28,w=2)
        l(d if i not in (2,7,0) else e,x-3,26-q*intense,x+2,26+q*intense,w=2)
    if i==0:
        p(steel[1],22,32,34,34,45,31,43,39,35,45,24,40)
        p(steel[2],35,35,44,32,42,38,35,43)
        for x in (27,30,38,41):l(steel[0],x,36,x,39)
        l(B,18,24,34,27,46,23,w=2);g(34,25,3,gold)
    if i in (1,6):
        if i==1:
            p(d,19,34,25,37,32,35,42,36,44,44,40,42,39,50,36,48,31,55,22,48,23,45,18,46)
            p(e,21,35,29,39,40,36,39,45,36,44,31,53,25,46,26,43,21,44)
            p(k,23,36,31,40,40,37,36,43,34,42,31,50,29,43)
            l(d,30,39,34,38,38,39);l(W,25,38,31,36,34,37,w=2)
            p(a,5,26,13,20,19,10,33,5,43,7,36,10,42,19,50,22,46,26,32,23,18,29)
            p(b,13,22,21,11,34,6,39,7,31,10,39,18,23,19)
            l(c,7,25,22,20,39,19,48,22,w=2)
            l(B,16,18,28,16,38,16)
            s(25,13,3,C);s(16,23,2,W);g(34,18,3,cyan)
        else:
            p(red[0],5,19,16,18,23,10,38,10,43,19,50,17,45,24,21,25,9,23)
            p(red[1],17,18,24,11,37,11,41,18)
            l(red[2],20,16,25,12,35,12,w=2)
            p(red[1],8,20,28,20,49,15,45,21,25,23)
            l(B,23,21,41,18,49,15)
            l(B,6,20,18,23,39,22,49,18,w=2)
            p(C,16,22,4,17,3,9,7,11,7,6,15,10,18,19)
            p('#ff9635',15,20,6,13,6,10,14,14,9,9,15,12);l(W,5,9,17,22);g(17,21,3,cyan)
    if i in (2,3,7):
        l(k,19,29,25,24,34,19,43,24,w=2)
        if i==3:
            p(C,16,21,5,14,4,7,10,8,15,12);l('#ff741b',6,10,16,21,w=2);g(16,21,3,gold)
        else:
            p(a,18,33,32,36,45,33,40,42,28,44,21,40)
            l(b,21,35,33,38,43,35,w=2)
            if i==7:
                g(33,19,4,bone);o(K,32,19,1);o(K,35,19,1)
                for x in (14,19,24):p(bone[1],x,41,x+4,43,x+2,49)
            else:
                p(red[0],14,36,29,42,44,38,40,45,28,49,17,44)
                l(red[1],16,39,29,44,43,40,w=3);l(red[2],19,40,29,43)
    if i==4:
        l(A,14,23,29,21,43,22,w=4);l(B,14,22,32,20,43,21)
        for x,q in [(17,-1),(40,1)]:
            p(bone[0],x,25,x+9*q,20,x+10*q,10,x+6*q,16,x,17)
            p(bone[2],x,22,x+7*q,19,x+10*q,10,x+5*q,17,x,18)
        g(33,21,3,cyan)
        for x in (25,29):l('#0877bb',x,34,x+2,39,w=2)
    if i==5:
        p(e,16,29,19,17,31,13,43,17,45,26,34,20,22,26,19,32)
        l(C,18,24,28,18,35,17,w=2)
        for n,col in [(3,A),(2,B),(1,W)]:z.d.ellipse((12,6,46,16),outline=col,width=n)
        s(42,8,4,C);l(B,19,21,33,24,43,20);g(33,23,3,red)
    if i==8:
        l(red[0],12,25,29,21,43,22,w=5);l(red[1],12,24,29,20,43,21,w=3)
        l(red[2],18,22,31,19);g(34,21,3,gold)
    if i==9:
        l(K,12,25,39,18,w=5);l(B,12,24,39,17,w=2)
        for x,y in [(25,20),(39,18)]:
            o(K,x,y,7);g(x,y,6,gold);o(teal[0],x,y,4);o(cyan[1],x,y,3)
            l(cyan[0],x-2,y+2,x+2,y+1,w=2);l(W,x-2,y,x,y-2,w=2)
    if i in (3,4):
        for x,y in [(9,47),(12,42),(17,41),(21,43),(23,47)]:
            o(bone[0],x,y,4);o(bone[2] if i==4 else wood[1],x,y-1,3)
        o(wood[0],16,51,8,5);o(wood[1],16,50,7,4);l(wood[2],10,49,14,46,19,46,w=2)
        for x in (12,19):o(C,x,51,1)
    if i in (0,5,7,8):g(31,46,4,gold if i!=7 else lime)
    if i==8:
        for x,y in [(18,40),(21,44),(25,47),(37,46),(41,42)]:g(x,y,2,wood)
    return z.a

def item(i,left):
    z=Pen()
    p,l,r,o,g,s=paint(z)
    a,b,c=steel
    A,B,C=gold
    if left and i==0:
        p(A,4,40,16,35,27,40,25,51,16,58,6,52)
        p(B,5,40,16,36,26,40,24,50,16,56,7,51)
        p(red[0],7,41,16,38,24,41,22,50,16,54,9,50)
        l(C,5,41,16,36,25,40)
        for x,y in [(0,6),(6,0),(4,4),(4,-4)]:l(C,16-x,46-y,16+x,46+y)
        g(16,46,4,gold)
    elif left and i==5:
        r(A,6,39,23,56);r(bone[2],7,40,22,54);r(red[0],6,41,23,55);r(red[1],9,42,21,53)
        l(B,8,42,8,54,w=2);s(16,48,5,C)
        for y in (42,52):r(B,20,y,23,y+2)
    elif i in (0,2):
        x=14 if left else 51
        q=-1 if left else 1
        t=26 if i==2 else 14
        r(A,x-1,40,x+1,54)
        p(B if i==0 else b,x-3,41,x-3,t+8,x+6*q,t,x+3, t+10,x+3,41)
        p(C if i==0 else c,x-2,39,x-2,t+9,x+6*q,t,x,t+11,x,39)
        l(W,x-2,38,x-2,t+9,x+6*q,t)
        l(A,x-6,39,x,42,x+6,39,w=3);l(C,x-6,38,x,41,x+6,38)
        g(x,41,3,red if i==0 else teal)
    elif i in (1,5,7):
        l(wood[0],50,56,52,24,w=5);l(wood[2],49,55,51,23,w=2)
        for y in (31,35,53):l(B,48,y,53,y)
        if i==1:
            p(A,51,33,44,25,45,21,51,27,59,20,58,26)
            l(C,45,23,51,29,58,23,w=2)
            p(cyan[0],46,18,52,8,57,17,52,26)
            p(cyan[1],46,18,52,8,55,17,51,24)
            p(W,47,18,52,9,51,17,49,20)
        if i==5:
            for x,y in [(10,0),(0,11),(7,7),(7,-7)]:l(B,52-x,24-y,52+x,24+y,w=3)
            g(52,24,7,gold);s(52,24,5,W)
        if i==7:
            o(bone[0],52,23,8,7);o(bone[2],52,22,7,6);r(bone[1],48,26,56,31)
            for x in (49,55):o(K,x,23,2);o(lime[1],x,24,1)
            for x in (50,53):l(K,x,29,x,31)
            p(lime[0],46,13,45,7,49,10,53,3,54,9,59,6,57,13,52,15)
            p(lime[1],47,12,51,10,53,6,53,12,57,9,54,14,50,14)
            s(52,12,3,W)
    elif i==3:
        l(bone[1],46,23,42,43,47,57)
        curve=(45,21,46,26,53,32,55,42,53,50,47,55,47,58)
        l(wood[0],*curve,w=4);l(wood[2],*curve,w=2)
        l(C,36,43,59,43,w=2)
        p(lime[1],34,41,40,41,45,43,40,46,34,46,37,43)
        p(lime[2],56,39,62,43,56,47);l(W,56,42,60,43)
    elif i==4:
        l(wood[0],47,55,52,22,w=5);l(wood[2],46,54,51,22,w=2)
        for q in (-1,1):
            p(a,51,21,51+9*q,14,51+11*q,23,51+8*q,33,51,27)
            p(b,51,22,51+9*q,14,51+10*q,24,51+8*q,31,51+4*q,26)
            l(c,51+9*q,15,51+10*q,24,51+8*q,31,w=2)
            l(W,51+9*q,17,51+10*q,22)
        g(51,24,4,gold)
    elif i==6:
        l(wood[0],22,51,55,29,w=6);l(wood[2],22,49,55,27,w=2)
        for x in (50,54,58):g(x,60-x//2,2,gold)
        o(wood[0],22,49,11,9);o(wood[1],25,47,11,8);o(wood[2],26,46,10,7)
        l(C,17,46,21,41,28,40,w=2);o(wood[0],30,45,5);o(K,30,45,3)
        for y in (48,50,52):l(W,22,y,53,y-20)
        l(wood[0],20,47,25,53,w=2)
    elif i==9:
        l(A,46,54,53,25,w=6);l(B,46,54,53,25,w=4);l(C,45,52,52,25)
        p(A,44,19,49,14,57,14,62,20,60,27,54,31,46,28)
        p(B,44,19,49,14,57,14,61,20,58,26,52,29,46,26)
        l(C,45,20,49,15,56,15,w=2)
        p(K,48,20,51,17,56,17,58,21,55,25,50,25)
    if i==8:
        x=14 if left else 50
        p('#f53816',x-8,49,x-9,38,x-5,41,x-3,31,x,37,x+5,28,x+5,39,x+9,36,x+8,49,x,55)
        o(B,x,45,8);o(C,x,44,7)
    if (not left and i!=6) or i in (2,8):
        x=14 if left else [51,50,51,53,48,50,0,50,50,48][i]
        y=46 if i!=8 else 45
        o(K,x,y+1,5,5)
        pal=steel if i==0 else teal if i==2 else bone if i==7 else wood if i in (3,9) else skin
        o(pal[0],x,y,5);o(pal[1],x,y-1,4)
        for dx in (-3,0,3):l(pal[2],x+dx,y-3,x+dx,y-1,w=2)
        l(pal[2],x-4,y,x-1,y+1,w=2)
    return z.a
def frame(i,j):
    z=Pen()
    col=[gold,cyan,teal,lime,cyan,gold,red,lime,gold,cyan][i][1]
    dx,dy=[(0,0),(4,2),(-4,3),(1,-4)][j]
    if j==1:
        for x,y in [(2,42),(6,51),(11,34)]:z.p(col,x,y,x+22,y-5,x+20,y+1)
    body=adventurer(i,j)
    body=ink(body)
    for y in range(64):
        shift=round(dx*(57-y)/39)
        z.a.alpha_composite(body.crop((0,y,64,y+1)),(shift,y+dy))
    for left in (True,False):
        if left and i not in (0,2,5,8):continue
        tool=ink(item(i,left))
        angle=[0,-24,14,-5][j] if not left else [0,-19,-10,12][j]
        if i in (3,6):angle=[0,-6,5,3][j]
        if i==6:angle=[0,-13,8,-4][j]
        if i==4:angle=[0,-49,7,-4][j]
        if i==7:angle=[0,-5,9,-3][j]

        layer=Image.new('RGBA',(100,100))
        layer.alpha_composite(tool,(18,18))
        layer=layer.rotate(angle,center=(32 if left else 68,64))
        x,y=[(0,0),(5,-1),(-2,1),(0,-7)][j] if not left else [(0,0),(3,2),(7,-2),(0,-6)][j]
        if not left:
            y+=[0,7,6,0][j]
            if i==6:y=[3,6,4,-1][j]
            if i==3:y=[0,0,1,-4][j]
            if i==4:y=[-7,2,14,-11][j]
            if i==8:y=[0,-4,0,-8][j]
            if i==7:y=[0,1,7,-4][j]
        x1,y1,x2,y2=layer.getbbox()
        z.a.alpha_composite(layer,(max(1-x1,min(63-x2,x-18)),max(1-y1,min(63-y2,y-18))))
    if i==6:
        z.l(C:=gold[2],51,15,51,8,58,6,58,13,w=2)
        for x,y in [(49,16),(56,14)]:z.o(C,x,y,2)
        z.star(55,21,3,W)
    if i==9:
        for x,y in [(7,0),(0,7),(5,5),(5,-5)]:z.l(gold[1],11-x,39-y,11+x,39+y,w=3)
        z.gem(11,39,5,gold);z.o(K,11,39,3);z.star(11,39,2,cyan[1]);z.star(5,31,3,W)
    if j==1:
        rim=Image.new('RGBA',z.a.size,col)
        rim.putalpha(z.a.getchannel('A').filter(ImageFilter.MaxFilter(3)))
        rim.alpha_composite(z.a);z.a=rim;z.d=ImageDraw.Draw(rim)
        for x,y,n in [(55,22,5),(47,11,3),(59,34,3),(10,32,3)]:z.star(x,y,n,col)
        z.l(W,43,58,54,54,62,45,w=2)
    if j==2:
        ward=Pen()
        shape=(39,37,50,33,61,37,59,48,50,56,41,48,39,37)
        ward.p((14,145,255,140),*shape);ward.l(cyan[1],*shape,w=2)
        ward.l(W,40,37,50,33,60,37);ward.star(50,44,6,cyan[2]);ward.star(59,34,4,W)
        z.a.alpha_composite(ward.a)
    if j==3:
        for x,y,n in [(6,19,4),(16,7,3),(45,5,4),(58,48,4),(9,54,3)]:z.star(x,y,n,gold[1])
    return z.a
def main():
    sheet=Image.new('RGB',(1016,10*202+58),'#151125')
    d=ImageDraw.Draw(sheet)
    font=ImageFont.truetype('DejaVuSans-Bold.ttf',17)
    for k,label in enumerate(['READY','ATTACK','GUARD','VICTORY']):
        d.text((322+k*198,28),label,'#fcd479',font,anchor='mm')
    for i,name in enumerate(names):
        y=56+i*202
        d.text((18,y+76),f'{i+1:02}', '#a58dcc',font)
        d.text((18,y+102),titles[i],W,font)
        strip=Image.new('RGBA',(256,64))
        for j in range(4):
            a=frame(i,j)
            if j==0:a.save(OUT/f'hero_{name}.png')
            strip.alpha_composite(a,(64*j,0))
            x=226+j*198
            d.rectangle((x,y,x+191,y+191),'#342c50' if i%2 else '#292341')
            tile=a.resize((192,192),0)
            sheet.paste(tile,(x,y),tile)
        strip.save(OUT.parent/'combat'/f'hero_{name}_combat.png')
    sheet.save(OUT.parent/'heroes_batch_a_sheet.png')
if __name__=='__main__':main()
