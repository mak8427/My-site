"""Draw the second party and its combat poses with Pillow."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFilter,ImageFont
root=Path(__file__).resolve().parent
names='tiefling dragonborn dwarf elf_mage druid samurai pirate alchemist valkyrie knight_dark'.split()
titles=['Tiefling Warlock','Gold Dragonborn','Rune Dwarf','High Elf Enchanter','Moss Druid','Ronin Blade','Sky Corsair','Plague Alchemist','Storm Valkyrie','Oathbreaker Knight']
K='#0c0916'
W='#fffdeb'
def pal(s):return ['#'+v for v in s.split()]
gold=pal('793221 cb671e ffb929 fff18a')
iron=pal('262040 525479 99abcd e0faff')
blue=pal('16163d 233282 3269d8 75ceff')
red=pal('390e2d 821335 d42b45 ff7555')
green=pal('0c302b 11704b 46b838 bbf854')
wood=pal('3b1928 783a27 c37139 ffc577')
purple=pal('200f38 482161 8834ae de76fc')
aqua=pal('113653 147b91 39e2db bafff6')
fire=pal('80212a d44319 ff8124 ffdf54')
skin=pal('863c40 d67852 ffbb7b ffe2a5')
lilac=pal('543065 9852a1 d98fe3 ffc5f3')
night=pal('110f25 25223e 453f60 827da1')
white=pal('564780 919dd2 d5eef8 ffffff')
pink=pal('6e0d72 d312a7 ff4ddf ffcfff')
C='#36efff'
def blank():return Image.new('RGBA',(64,64))
def start():
 global im,d
 im=blank();d=ImageDraw.Draw(im)
def p(c,*v):d.polygon(v,c)
def l(c,*v,w=1):d.line(v,c,width=w)
def r(c,x,y,u,v):d.rectangle((x,y,u,v),c)
def o(c,x,y,u,v):d.ellipse((x,y,u,v),c)
def edge(a,c=K):
 b=Image.new('RGBA',a.size,c);b.putalpha(a.getchannel('A').filter(ImageFilter.MaxFilter(3)));b.alpha_composite(a);return b
def gem(x,y,s,t):
 for z,c in [(s+1,K),(s,t[1]),(s-1,t[2])]:
  p(c,x,y-z-1,x+z,y,x,y+z+1,x-z,y)
 p(t[3],x,y-s,x,y+1,x-s+1,y);r(W,x-1,y-1,x,y-1)
def shine(x,y,s,c):
 p(c,x,y-s,x+1,y-1,x+s,y,x+1,y+1,x,y+s,x-1,y+1,x-s,y,x-1,y-1);l(W,x,y-1,x,y+1)
def plate(x,y,t):
 p(K,x-9,y+8,x-8,y+1,x-3,y-4,x+4,y-4,x+9,y+2,x+8,y+8)
 p(t[0],x-8,y+7,x-7,y+1,x-3,y-3,x+4,y-3,x+8,y+2,x+7,y+7)
 p(t[1],x-7,y+5,x-6,y+1,x-3,y-3,x+3,y-3,x+6,y+2,x+5,y+5)
 p(t[2],x-6,y+2,x-3,y-3,x+2,y-3,x+4,y,x-2,y)
 l(t[3],x-5,y,x-3,y-2,x+1,y-2);l(gold[2],x-7,y+5,x+6,y+5);r(W,x-4,y+4,x-3,y+5)
def braid(x,y,t):
 for j in range(3):
  u=x-j%2
  o(K,u-4,y-1,u+4,y+6);o(t[1],u-3,y,u+3,y+5)
  l(t[2],u-2,y+1,u+1,y+4,w=2);l(t[3],u+2,y+1,u,y+3);y+=4
 r(gold[0],x-3,y,x+2,y+3);r(gold[2],x-3,y+1,x+2,y+2);r(W,x-2,y+1,x-1,y+1)
 p(t[2],x-2,y+4,x+1,y+4,x+2,y+7,x-3,y+6)
def body(i):
 start()
 t=[red,green,iron,white,green,blue,blue,wood,blue,purple][i]
 h=[night,gold,fire,aqua,green,night,wood,night,white,night][i]
 f=[lilac,gold,skin,skin,wood,skin,skin,night,skin,night][i]
 # Mantle, lapels and clasp
 p(t[0],4,56,8,45,19,37,42,37,50,48,50,56)
 for a in [-1,1]:
  def side(c,*coords):p(c,*[30+a*v if j%2==0 else v for j,v in enumerate(coords)])
  side(t[1],1,56,14,40,20,47,18,56)
  side(t[2],8,56,14,44,15,51,13,56)
  side(gold[1],0,53,13,40,14,42,2,56)
  side(gold[3],1,52,10,44,8,48)
 plate(13,47,iron if i in (2,8) else h if i in (1,9) else t)
 if i in (0,9):
  p(t[1],16,45,5,31,20,36,43,35,49,32,43,46);l(t[3],7,33,16,36,19,41)
 gem(30,51,3,[pink,green,aqua,blue,gold,red,gold,green,aqua,pink][i])
 # Head and hair
 o(K,11,13,45,45);o(h[0],12,14,44,44)
 if i in (0,3,4,8):
  p(h[1],15,19,10,37,4,42,11,41,7,47,17,44,22,33,43,43,46,39,42,24)
  l(h[2],15,23,12,36,8,40,w=2);l(h[3],14,27,13,32)
 if i in (0,3,4):
  p(f[1],22,31,6,25,11,35,20,39);l(f[3],8,27,15,30,18,34);l(f[0],12,31,15,34);r(gold[2],14,36,15,39)
 p(f[0],17,25,39,19,43,26,43,38,36,45,26,45,18,39)
 p(f[1],18,26,40,22,42,27,42,38,36,44,27,44,19,38)
 p(f[2],22,27,39,23,42,28,42,37,36,42,29,42,23,38)
 if i not in (1,7,9):
  for x in (26,38):
   l(K,x-4,28,x+1,29 if x==26 else 27,w=2)
   r(f[3],x-3,31,x+2,35);r(K,x-1,30,x+2,35)
   col=[gold,gold,aqua,aqua,gold,red,blue,gold,blue,pink][i]
   r(col[2],x,32,x+1,34);r(W,x,31,x+1,31)
   if i in (0,4):r(gold[3],x-1,31,x+2,33)
  l(f[1],32,35,33,36,35,36);l(K,31,39,35,39,37,38);l(f[3],32,40,35,40)
  r(f[1],23,36,26,36)
 if i in (0,3,4):
  p(h[1],15,20,19,14,34,13,42,19,43,28,35,22,25,27,28,23,21,26,18,36,16,32)
  p(h[2],16,24,21,17,34,16,26,21,19,25,17,31)
  l(h[3],18,22,22,18,28,17,w=2)
 if i==0:
  for a in [-1,1]:
   def horn(c,*v,w=1):l(c,*[29+a*z if j%2==0 else z for j,z in enumerate(v)],w=w)
   for c,w in [(K,9),(red[1],7),(red[2],4)]:
    horn(c,10,19,16,16,19,10,16,6,11,7,10,10,w=w)
   horn(red[3],19,10,16,7,13,7);horn(red[0],14,14,18,17,w=2);horn(red[3],11,16,13,18)
  gem(31,21,3,pink)
  p(K,4,56,4,42,14,44,24,41,24,56);p(gold[3],5,43,14,45,23,42,23,53,14,55,5,53)
  p(red[1],5,45,14,47,23,44,23,55,5,55);l(gold[2],14,47,14,55);gem(9,50,2,pink)
 if i==1:
  for x,y in [(10,38),(7,30),(8,21),(13,14),(22,10)]:
   p(gold[0],x,y-5,x+16,y+2,x+10,y+10,x+4,y+7);p(gold[2],x+1,y-3,x+13,y+2,x+5,y+5);l(gold[3],x+2,y-2,x+9,y+1)
  p(gold[1],16,30,21,18,35,14,43,21,43,32,48,34,47,40,38,45,26,43)
  p(gold[2],19,29,26,18,36,16,42,22,41,34,25,36)
  for x in (20,33):
   p(gold[0],x,21,x-7,7,x+4,14,x+7,20);p(gold[3],x-5,10,x+3,15,x+5,19)
  p(K,21,25,34,29,32,35,26,34);r(fire[2],26,29,31,32);r(gold[3],28,29,30,32);l(K,30,29,30,32);r(W,27,29,28,29)
  l(gold[3],21,23,33,27,w=2);l(gold[0],18,33,23,37,28,37,w=2)
  p(gold[3],31,35,37,30,46,31,48,34,47,37,33,37);r(K,43,33,44,34)
  l(K,29,38,35,40,46,39,w=2);p(W,34,39,37,39,35,42);p(W,42,39,44,39,43,41)
 if i in (2,8,9):
  m=night if i==9 else iron
  for a in (-1,1):
   def wing(c,*v):p(c,*[28+a*z if j%2==0 else z for j,z in enumerate(v)])
   if i==2:
    wing(gold[0],11,24,20,22,25,15,24,8,20,13,12,15)
    wing(gold[2],12,21,19,20,23,15,24,10,20,15,12,16)
    wing(gold[3],14,16,20,15,23,12,20,17,14,18)
   if i==8:
    for j in (2,1,0):
     z=j*5
     wing(iron[1],11,26+z,20,21+z,24-j,7+z,15,15+z,10,15+z)
     wing(white[2],12,23+z,19,20+z,23-j,10+z,16,16+z,12,16+z)
     wing(W,14,19+z,23-j,10+z,17,19+z)
   if i==9:
    wing(m[1],8,23,15,6,16,15,23,11,19,27,14,34);wing(m[3],16,18,22,13,17,23)
  o(m[0],13,12,44,32);o(m[1],15,13,43,29)
  p(m[2],16,23,20,16,29,13,38,16,41,23);p(m[3],19,21,22,16,30,14,26,20)
  for x in (15,42):
   p(m[0],x,24,x+5,23,x+4,38,x,41);l(m[2],x+1,27,x+1,37,w=2)
  r(K,14,23,44,27);r(gold[2] if i!=9 else purple[2],14,24,44,25)
  if i==2:
   r(iron[1],28,14,33,26);r(iron[3],29,14,30,25)
   for x in (17,23,36,41):r(W,x,24,x+1,25)
   p(fire[0],17,34,24,38,39,38,44,34,43,46,33,56,22,51)
   for x in (20,26,32,38):p(fire[1],x,38,x+5,41,x+3,51,x,47)
   braid(24,37,fire);braid(37,37,fire)
   o(skin[1],28,34,36,39);r(skin[3],30,35,34,36)
   for x in (22,35):l(fire[2],x,28,x+5,29,w=2)
   l(fire[3],30,39,24,41,20,40,w=2);l(fire[3],34,39,39,41,42,39,w=2)
   r(K,37,30,40,34);r(C,38,31,39,33);r(W,38,31,39,31)
  elif i==8:
   braid(17,35,gold);gem(31,23,4,blue)
  else:
   p(m[1],22,17,21,8,28,15,32,4,36,15,41,10,40,20,32,29)
   l(m[3],28,16,32,6,32,14);gem(32,19,3,pink)
   p(m[0],17,27,43,27,42,41,33,47,20,41)
   p(K,18,27,43,27,42,34,33,37,21,34)
   for x,y,u,v in [(22,30,31,33),(36,33,42,30)]:
    l(pink[1],x,y,u,v,w=4);l(pink[3],x,y,u,v,w=2)
   p(m[2],20,35,33,38,42,35,41,40,33,46,23,41);l(m[3],33,38,33,45)
   for x in (26,29,36,39):l(K,x,38,x,41)
 if i==3:
  l(white[1],15,19,30,24,41,18,w=4);l(W,16,18,30,23,41,17)
  p(white[3],24,10,26,17,31,19,36,16,37,10,39,16,36,21,30,23,24,20,22,15)
  gem(31,21,3,blue);gem(9,15,2,aqua);gem(5,35,2,blue)
  braid(18,36,aqua)
 if i==4:
  for a in (-1,1):
   for c,w in [(K,6),(wood[1],4),(wood[3],1)]:
    for pts in [(10,21,18,15,20,6),(17,16,22,13,23,9),(12,18,12,10,14,7)]:
     l(c,*[28+a*z if j%2==0 else z for j,z in enumerate(pts)],w=w)
  for x,y in [(10,20),(14,16),(19,19),(25,16),(33,16),(39,18),(7,44),(15,45),(21,48)]:
   p(green[0],x-2,y-3,x+7,y,x+8,y+7,x,y+5);p(green[2],x-1,y-2,x+6,y+1,x+6,y+5,x+1,y+4);l(green[3],x,y-1,x+4,y+3)
  gem(30,21,3,gold)
  for x in (23,38):l(green[0],x,36,x+1,38)
 if i==5:
  o(night[1],10,10,21,20)
  p(wood[0],3,25,25,10,32,10,51,25,43,29,14,29)
  p(gold[1],4,24,26,11,31,11,49,24,33,26,13,26)
  p(gold[2],5,24,26,11,30,11,37,23)
  for x in range(7,48,5):l(wood[1],26+(x-7)//7,13,x,24)
  l(gold[3],6,24,27,12,31,12,w=2);l(gold[3],4,25,26,27,50,25)
  p(red[1],18,35,29,39,42,36,40,44,28,49,18,44)
  l(red[3],19,36,29,40,40,37);l(red[2],25,42,33,43,39,41,w=2)
  p(red[2],20,40,4,36,9,41,3,43,17,45)
  for y in (47,51,55):l(red[2],6,y,18,y,w=2);r(gold[3],10,y,11,y)
 if i==6:
  p(red[2],14,22,39,21,43,28,19,29,9,36);l(red[3],18,26,37,25)
  p(blue[0],4,14,15,17,22,9,34,8,42,16,50,13,45,24,14,27)
  p(blue[1],9,17,17,20,23,11,33,10,40,19,45,17,42,22,16,24)
  l(gold[2],5,15,16,18,22,10,34,9,41,17,49,14,w=2);l(gold[3],13,25,44,22)
  o(W,24,13,34,20);r(W,27,19,32,22)
  for x in (26,31):r(K,x,16,x+1,18)
  l(K,18,28,30,34,40,26,w=2);o(K,21,29,31,36);l(iron[1],23,30,28,30)
  p(K,29,39,39,37,36,42,32,42);l(W,31,39,37,38)
  o(gold[2],15,35,19,41);o(K,16,36,18,39)
  o(gold[0],6,43,21,56);o(gold[2],7,44,20,55);o(blue[0],9,45,18,54);shine(14,50,5,gold[3]);l(red[2],14,49,17,46)
 if i==7:
  p(night[1],11,24,17,10,34,8,40,22);p(night[2],16,22,19,12,28,10,25,19)
  l(wood[2],15,19,38,17,w=4);r(gold[2],26,16,32,20);r(K,28,17,31,19)
  o(K,4,20,49,27);l(night[3],5,23,21,21,46,21,w=2)
  p(K,23,36,35,29,46,35,50,44,37,40,31,43)
  p(wood[1],27,36,36,31,45,36,49,43,38,39,32,41)
  p(wood[2],34,34,39,33,45,37,47,40);l(wood[3],36,33,43,36)
  for x in (34,38,42):r(K,x,37,x,38)
  for x,y,s in [(40,30,4),(25,31,6)]:
   for j,c in enumerate([K,gold[1],gold[3],fire[1],gold[2]]):
    z=s-j;o(c,x-z,y-z,x+z,y+z)
   r(W,x-2,y-2,x,y-1)
  l(wood[0],11,43,35,56,w=6)
  for j,c in enumerate((pink,aqua,green)):
   x=12+j*6;y=43+j*3;r(gold[2],x,y,x+2,y+1);r(c[1],x-1,y+2,x+3,y+6);r(c[3],x,y+2,x+1,y+4)
 return edge(im)
def weapon(i):
 start()
 if i in (0,1):
  x,y=(51,37) if i==0 else (50,20)
  q=pink if i==0 else fire
  for j in range(3):
   a=8-j*2
   p(q[j],x-a,y-4,x-a+2,y-12+j*3,x-3,y-8+j*2,x+1,y-18+j*4,x+3,y-9+j*2,x+a,y-12+j*3,x+a,y-3,x+3,y,x-3,y)
  shine(x,y-5,4,W)
 if i in (1,2,4,8):
  l(wood[0],46,56,51,22,w=5);l(wood[2],45,56,50,22,w=2)
  for y in (32,35,50):l(gold[2],47,y,50,y)
 if i==1:
  p(gold[1],44,18,52,13,59,16,56,20,60,28,53,25,51,21,44,22)
  l(gold[3],58,16,55,20,59,27,w=2);gem(51,19,3,green)
 if i==2:
  p(iron[0],41,15,57,17,60,20,58,32,40,29)
  p(iron[1],42,16,58,18,57,30,41,28);l(iron[3],42,16,58,18,w=2)
  for x in (43,56):l(iron[2],x,18,x-1,28,w=2)
  l(C,48,27,49,19,53,23,46,24,w=2);l(W,49,20,49,25)
 if i==3:
  for x,y,z in [(51,26,6),(46,13,3),(58,16,2),(57,37,2)]:gem(x,y,z,aqua if z<5 else blue)
  shine(53,23,4,C)
 if i==4:
  l(wood[1],49,29,56,23,56,16,51,12,45,16,46,21,w=5);l(wood[3],48,28,55,22,55,16,51,13,46,16)
  for x,y,a in [(53,15,1),(50,13,-1),(54,25,1)]:
   p(green[2],x,y,x+a,y-6,x+6*a,y-9,x+5*a,y-3);l(green[3],x,y,x+5*a,y-7)
  gem(50,20,3,green)
 if i in (5,6,9):
  if i==5:
   l(iron[1],43,46,55,25,59,11,w=5);l(iron[3],42,45,54,24,59,10,w=3);l(C,45,44,57,24,60,11);shine(56,22,4,C)
  elif i==6:
   p(iron[1],43,44,54,28,59,19,59,31,55,38,46,46);p(iron[3],44,44,56,28,58,23,57,32,53,38);l(W,46,44,56,34,59,25)
   l(gold[2],51,42,52,50,44,54,40,51,w=3)
  else:
   p(purple[1],40,41,51,15,59,8,60,20,49,45)
   p(night[1],42,40,53,16,58,11,58,21,48,43)
   l(pink[2],41,40,52,15,59,9);l(purple[3],49,43,60,19)
   for x,y in [(54,21),(51,29),(48,37)]:l(pink[2],x-2,y+2,x+2,y,x-1,y-2,w=2);r(W,x,y,x,y+1)
  l(gold[1],39,39,51,46,w=4);l(gold[3],39,38,52,45)
  if i==9:gem(45,42,3,pink)
 if i==7:
  o(aqua[2],43,32,59,46);o(aqua[0],44,33,58,45);r(aqua[3],48,26,54,34);r(aqua[0],49,27,53,34)
  r(white[3],47,26,55,27);p(green[2],45,37,53,35,57,37,56,42,52,45,48,44,45,41)
  l(green[3],46,37,54,36,57,38,w=2);r(W,46,38,47,40)
  for x,y in [(51,22),(57,18),(54,12),(53,40)]:o(green[3],x-1,y-1,x+1,y+1)
 if i==8:
  p(blue[2],45,25,53,7,56,22,50,30);p(W,46,24,53,8,51,22);l(C,55,21,53,10,w=2)
  l(C,57,9,59,15,56,20,60,26,54,31);gem(50,25,3,aqua)
 x=50 if i in (0,3,7) else 46
 y=42 if i in (0,3) else 48
 platecolor=lilac if i==0 else skin if i in (3,6) else iron if i in (2,8) else night
 p(night[1],x-5,y,x+2,y,x+1,56,x-8,56)
 l(gold[1],x-6,y+5,x+1,y+6,w=2)
 o(K,x-6,y-4,x+5,y+5);o(platecolor[1],x-5,y-3,x+4,y+4)
 r(platecolor[2],x-3,y-3,x+3,y);l(platecolor[3],x-2,y-3,x+2,y-3)
 l(platecolor[0],x,y+2,x+4,y+2)
 if i in (0,3):l(platecolor[2],x-2,y-1,x+7,y-3,w=3)
 return edge(im)
def frames(i):
 global im
 b=body(i);a=weapon(i)
 col=[pink,fire,aqua,aqua,green,aqua,gold,green,aqua,pink][i][2]
 for j in range(4):
  start()
  x,y=[(0,0),(3,1),(0,2),(1,-2)][j]
  im.alpha_composite(edge(b,col) if j==1 else b,(x,y))
  if j==2:
   a2=a.rotate(10,center=(47,46))
  else:a2=a
  im.alpha_composite(edge(a2,col) if j==1 else a2,[(0,0),(-1 if i in (3,5) else 0,-1 if i==1 else -3),(-2,0),(-1,-2)][j])
  if j==1:
   for x,y,s in [(8,35,4),(16,14,3),(56,11,5),(57,43,4),(5,47,2)]:shine(x,y,s,col)
   l(col,2,41,12,41);l(col,5,51,17,51)
  if j==2:
   p('#124878',40,36,49,32,59,36,57,46,49,54,42,47)
   l(C,40,36,49,32,59,36,57,46,49,54,42,47,40,36,w=2)
   shine(49,42,7,C);shine(58,35,4,W)
  if j==3:
   for x,y,s in [(6,16,5),(38,6,3),(57,8,5),(7,50,3),(56,50,4)]:shine(x,y,s,gold[2])
  # Leave a transparent gutter even on the highest jump.
  if im.getbbox()[1]==0:
   shifted=blank();shifted.alpha_composite(im,(0,1));im=shifted
  yield im
sheet=Image.new('RGB',(4*192+224,10*192),'#322e46')
sd=ImageDraw.Draw(sheet);font=ImageFont.truetype('DejaVuSans-Bold.ttf',17)
for i,name in enumerate(names):
 strip=Image.new('RGBA',(256,64))
 for j,a in enumerate(frames(i)):
  if j==0:a.save(root/f'hero_{name}.png')
  strip.alpha_composite(a,(64*j,0))
 strip.save(root.parent/'combat'/f'hero_{name}_combat.png')
 y=i*192
 if i%2:sd.rectangle((0,y,991,y+191),'#423c56')
 sd.text((16,y+60),str(i+11),gold[2],font)
 sd.text((16,y+88),titles[i],W,font)
 big=strip.resize((768,192),Image.Resampling.NEAREST);sheet.paste(big,(224,y),big)
sheet.save(root.parent/'heroes_batch_b_sheet.png')
