"""Rebuild combat strips and review sheets with Python 3 and Pillow."""
from pathlib import Path
from math import sin, cos, tau
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent
ROOT = OUT.parent
W, G, R, C, V, D = '#ffffed','#ffce32','#ff3758','#36efff','#b85aff','#271634'
mon = dict(rat=[(12,24)], slime=[(17,24),(31,24)], goblin=[(18,21),(30,21)],
 skeleton=[(19,21),(30,21)], mimic=[(16,15),(32,15)], myconid=[(19,31),(29,31)],
 beholder=[(24,22)], orc=[(17,21)], imp=[(18,21),(30,21)], wraith=[(18,23),(30,23)],
 wyrm=[(30,21)], golem=[(20,14),(28,14)])
boss = dict(isa=('ff4c94',32,28), cawa=('22eaff',33,28), ari=('ffae23',33,28),
 stefano=('a071ff',32,28), ico=('ff6224',31,28), ferdi=('25baff',31,29),
 maty=('ff3183',27,28), dada=('37ffbe',33,27))
heroes = ['croupier','high_roller','cardsharp']
def blank(n=48):
    return Image.new('RGBA',(n,n))
def star(a,x,y,r,color=G):
    d=ImageDraw.Draw(a)
    for k,c in [(r,color),(r-2,W)]:
        if k>0:
            b=k//3
            d.polygon([(x,y-k),(x+b,y-b),(x+k,y),(x+b,y+b),(x,y+k),(x-b,y+b),(x-k,y),(x-b,y-b)],c)
def ring(a,x,y,r,c,width=1,h=None):
    h=h or r
    ImageDraw.Draw(a).ellipse((x-r,y-h,x+r,y+h),outline=c,width=width)
def glow(a,c,size=3,opacity=160):
    layer=Image.new('RGBA',a.size,c)
    layer.putalpha(a.getchannel('A').filter(ImageFilter.MaxFilter(size)).point(lambda p:p*opacity//255))
    return layer
def shade(a,c,f):
    t=Image.blend(a,Image.new('RGBA',a.size,c),f)
    t.putalpha(a.getchannel('A'))
    return t
def strip(name,frames):
    n=frames[0].width
    out=Image.new('RGBA',(4*n,n))
    for j,a in enumerate(frames):
        assert a.size==(n,n)
        out.alpha_composite(a,(j*n,0))
    out.save(OUT/(name+'.png'))
    return out
def pose(group,key,j):
    hero=group=='hero'
    big=group=='boss'
    src=Image.open(ROOT/(dict(hero='class',boss='friend',mon='mon')[group]+'_'+key+'.png')).convert('RGBA')
    n=48 if group=='mon' else 64
    a=blank(n)
    if big:
        col,x,y=boss[key]
        col='#'+col
        eyes=[(x-8,y),(x+8,y)]
    else:
        col=G if hero else R
        eyes=mon.get(key,[])
    if not j:
        a.alpha_composite(src,(8,13) if hero else (0,0))
        return a
    # Anchor feet while shifting shoulders and head toward or away from opponent.
    w=src.width
    scale=(1 if hero else .89) if j!=3 else (1 if hero else .81 if big else .49)
    h=round(w*scale)
    width=w if hero or (j==3 and not big) else round(w*.86)
    lean=([0,8,-6,2] if hero else [0,-8,8,7 if big else 0])[j]
    left=([0,7,9,8][j] if hero else (n-width-lean)//2)
    top=n-h-(11 if hero and j==3 else 3 if hero else 0)
    def point(x,y):
        return (left+round(x*width/w+lean*(1-y/w)),top+round(y*h/w))
    body=blank(n)
    tile=src.resize((width,h),0)
    for row in range(h):
        body.alpha_composite(tile.crop((0,row,width,row+1)),(point(0,row*w/h)[0],top+row))
    d=ImageDraw.Draw(a)
    if j==1:
        for i in range(6):
            x=n//2+i*4-10
            y=n-6-i*6
            dx=-17 if hero else 17
            d.polygon([(x,y),(x+dx,y-6),(x,y-4)],col)
        a.alpha_composite(glow(body,col,5,85))
        a.alpha_composite(glow(body,col,3,240))
        a.alpha_composite(body)
        for x,y in eyes:
            x,y=point(x,y)
            d.line((x-3,y,x+6,y-2),col,3)
            d.line((x-2,y,x+2,y),W)
        if hero:
            d.polygon([(48,23),(57,19),(62,32),(53,36)],W,G,2)
            d.polygon([(55,24),(59,27),(56,32),(52,29)],R)
            star(a,57,18,6)
            star(a,45,34,4)
        else:
            star(a,6,n//2+6,6,col)
            star(a,n-7,12,5,col)
            star(a,n-12,5,3,col)
    elif j==2:
        a.alpha_composite(glow(body,C if hero else R,3,255))
        a.alpha_composite(shade(shade(body,C if hero else R,.24),W,.19))
        for x,y in eyes:
            x,y=point(x,y)
            r=4 if len(eyes)==1 else 2
            for thickness,color in [(3,W),(1,D)]:
                for s in [-1,1]:
                    d.line((x-r,y-s*r,x+r,y+s*r),color,thickness)
        if big:
            x,y=point(boss[key][1],37)
            d.ellipse((x-3,y-2,x+3,y+3),D,W)
        if hero:
            d.polygon([(39,33),(49,29),(60,33),(58,45),(49,54),(41,45)],'#2165ae',C,2)
            d.polygon([(49,32),(57,35),(55,44),(49,50)],'#50cfff')
            star(a,49,40,7)
            star(a,58,33,5,C)
        else:
            star(a,6,n//2,6,R)
            star(a,6,n//2-10,4,G)
            star(a,15,n//2+9,4,G)
    elif hero:
        a.alpha_composite(body)
        for x,y,r in [(8,19,6),(52,9,6),(57,32,4),(23,5,4),(14,52,3)]:
            star(a,x,y,r)
        ring(a,32,59,13,G,1,2)
    else:
        a.alpha_composite(shade(body,D,.39))
        y=top-1 if big else top+2
        ring(a,n//2,y,16,'#e79539',1,4)
        for dx,dy in [(-14,2),(0,-4),(14,1)]:
            star(a,n//2+dx,y+dy,5)
        for x in [4,n-5]:
            d.rectangle((x-1,n-7,x+1,n-5),'#dca482')
            d.point((x,n-10),W)
    return a

def ray(angle,r):
    return (round(24+r*cos(angle)),round(24+r*sin(angle)))
def effect(key,j):
    a=blank()
    d=ImageDraw.Draw(a)
    color=dict(slash=C,fire='#ff541a',lightning=C,star=G,void=V,ko=R)[key]
    r=[8,17,22,23][j]
    if key=='slash':
        for offset,c,width in [(0,'#1c95ff',5),(1,C,3),(2,W,1)]:
            pts=[(x,round(46-x-7*sin(x*tau/92))+offset) for x in range([3,3,10,26][j],[17,35,44,45][j])]
            d.line(pts,c,max(1,width-j//2))
        star(a,*pts[-1],5-j,C)
    elif key=='lightning':
        pts=[(29,1),(17,18),(26,16),(15,32),(24,30),(18,45)]
        for width,c in [(7,'#2064ec'),(5,C),(2,W)]:
            d.line(pts[:[3,6,6,1][j]],c,width,joint='curve')
        if j:
            for s in [-1,1]:
                d.line([(22,28),(22+s*10,19),(22+s*9,13),(22+s*19,6+j*3)],C,2)
            star(a,19,40,8-j,G)
    else:
        count=dict(fire=13,ko=14,void=8,star=5)[key]
        if key in ('ko','void') or j>=2:
            ring(a,24,24,r-1,color,2 if j==2 else 1)
        if j<3:
            for size,c in [(r,color),(r-4,C if key=='void' else G),(r-7,W)]:
                if size<1: continue
                pts=[]
                for i in range(2*count):
                    length=size*(.43 if i%2 else .65 if key=='void' and i%4 else .74 if key=='fire' and i%6 else 1)
                    pts.append(ray(i*tau/(2*count)-tau/4,length))
                d.polygon(pts,c)
            if key=='fire':
                for i in range(5):
                    x=24+(i-2)*r//3
                    y=24-r*(9 if i%2 else 7)//10
                    b=max(2,r//4)
                    d.polygon([(x-b,26),(x-b,y+6),(x,y+8),(x+2,y),
                               (x+b,21),(x+b,26)],color)
                    d.polygon([(x-b,27),(x+1,y+6),(x+b,27)],G)
            star(a,24,24,r//2+2,W)
    for i in range(7):
        x,y=ray(i*tau/7+.3,r-2)
        if j>=2 or i%3==0:
            star(a,x,y,3 if j==3 or i%3==0 else 1,G if key=='lightning' else color)
    result=glow(a,color,3,98)
    result.alpha_composite(a)
    return result

def sheet(rows,filename,columns,zoom):
    height=(len(rows)+columns-1)//columns
    page=Image.new('RGB',(columns*264,height*68),'#111226')
    for i,row in enumerate(rows):
        for j in range(4):
            n=row.height
            x=i//height*264+j*66
            y=i%height*68
            ImageDraw.Draw(page).rectangle((x,y,x+64,y+65),'#242540')
            tile=row.crop((j*n,0,j*n+n,n))
            page.paste(tile,(x+(64-n)//2,y+(64-n)//2),tile)
    page.resize((page.width*zoom,page.height*zoom),0).save(ROOT/filename)
if __name__=='__main__':
    rows=[strip(f'{group}_{key}_combat',[pose(group,key,j) for j in range(4)])
          for group,keys in [('mon',mon),('boss',boss),('hero',heroes)] for key in keys]
    sheet(rows,'combat_sprites_sheet.png',2,2)
    sheet([strip('vfx_'+k,[effect(k,j) for j in range(4)]) for k in
           ['slash','fire','lightning','star','void','ko']],'combat_vfx_sheet.png',1,2)
