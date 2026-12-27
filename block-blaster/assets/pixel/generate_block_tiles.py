"""Rebuild the campaign atlas and its nearest-neighbor proof with Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
NAMES = [
    "Cellar Oak & Wax", "Velvet Ruby Parlor", "Fortress Marble Chess",
    "Sapphire Tactical Vault", "Foundry Riveted Plate", "Clockwork Brass Coil",
    "Casino Clay Chips", "Starr-Drop Gold Gems", "Gladiator Forged Iron",
    "Molten Titan Core", "Carnival Painted Blocks", "Chaos Neon Dice",
    "Speedway Turbo Tiles", "Hyper-Volt Candy Neon", "Citadel Obsidian Stone",
    "Sovereign System Core",
]
BOSSES = "Isa Caua Ari Stefano Ico Ferdi Maty Dada".split()
RAMPS = [
    "581035 99153d cf1747 ff3760 ff8090 ffd6c1",
    "102e60 124a97 007ece 00caff 65faff e0ffff",
    "682809 9e4805 db8100 ffc315 ffea55 ffffc1",
    "093d42 066445 00a554 23e86c 95ff86 ecffbd",
    "381368 5c1baa 8429dc b558ff e398ff ffe3ff",
    "662025 a33216 e34c0a ff7520 ffac58 ffe0a1",
]
SOCKETS = "382029 351729 212740 102549 272735 332331 07302c 11302c 34242a 301821 291630 2f1338 191e36 181832 181733 0e1b36".split()
INK, BRASS, GOLD, CREAM = "#0b081b", "#9d4817", "#ffb52e", "#fff598"
STEEL, SILVER, CYAN = "#475374", "#ccdffa", "#42faff"


def tile(r, c):
    im = Image.new("RGBA", (16, 16), INK)
    d = ImageDraw.Draw(im)

    def box(x, y, u, v, color):
        d.rectangle((x, y, u, v), color)

    def line(color, *pts):
        d.line(pts, color)

    def bevel(i, light, dark, face):
        j = 15-i
        box(i, i, j, j, face)
        line(light, i, j-1, i, i, j-1, i)
        line(dark, i, j, j, j, j, i)

    def diamond(x, y, w, h, color):
        d.polygon([(x,y-h),(x+w,y),(x,y+h),(x-w,y)], color)

    if c == 6:
        base = bytes.fromhex(SOCKETS[r])
        def shade(n):
            return tuple(max(0, v+n) for v in base)
        bevel(1, shade(-13), shade(16), shade(0))
        line(shade(-8), 2, 13, 2, 2, 13, 2)
        if r in (0, 2, 4, 8, 14):
            line(shade(-8), 2, 8, 13, 8)
            x = 4+r%7
            line(shade(-8), x, 3, x, 7)
        elif r in (3, 5, 12, 13, 15):
            line(shade(10), 3, 5, 6, 5, 8, 3)
            line(shade(10), 12, 11, 9, 11, 8, 12)
        elif r != 6:
            diamond(8, 8, 4, 5, shade(6))
            diamond(8, 8, 3, 4, shade(0))
        for i in range(9):
            d.point((3+(i*7+r)%11, 3+(i*i+r*i)%11), shade(9 if i%2 else -6))
        return im

    deep, low, mid, bright, lit, white = ['#'+v for v in RAMPS[c].split()]
    bevel(1, lit, deep, mid)
    bevel(2, bright, low, bright)
    box(3, 10, 12, 12, mid)
    line(white, 2, 1, 6, 1)
    corners = [(3,3),(11,3),(3,11),(11,11)]
    if r == 0:
        for y in (5, 10):
            line(low, 2,y,13,y)
            line(lit, 2,y+1,12,y+1)
        line(mid, 4,8,7,8,8,7,10,7)
        line(mid, 7,3,10,3)
        for x,y in corners:
            box(x,y,x+1,y+1,deep)
            d.point((x,y), CREAM)
    elif r == 1:
        bevel(1, GOLD, BRASS, mid)
        bevel(2, lit, low, bright)
        for x,y in corners:
            line(mid,x,y,7,7)
            box(x,y,x+1,y+1,GOLD)
            d.point((x,y),CREAM)
        diamond(8,8,5,6,deep)
        diamond(8,7,4,5,CREAM)
        diamond(8,7,3,4,low)
        diamond(8,6,2,2,lit)
        d.point((8,5),white)
    elif r == 2:
        for y in (4,11):
            line(low,2,y,13,y)
            line(lit,2,y-1,13,y-1)
        for y,k in [(6,deep),(5,white)]:
            d.polygon([(3,y),(6,y+2),(8,y-1),(10,y+2),(12,y),(11,y+4),(4,y+4)],k)
        line(low,10,1,9,2,10,3)
        line(lit,5,12,10,12)
    elif r == 3:
        bevel(1,SILVER,STEEL,mid)
        bevel(2,deep,low,mid)
        for i in (0,15):
            s = 1 if i == 0 else -1
            line(CYAN,i+s*3,7,i+s*3,3,i+s*6,3)
            line(CYAN,i+s*3,9,i+s*3,12,i+s*6,12)
        diamond(8,8,4,5,deep)
        diamond(8,8,3,4,lit)
        diamond(8,8,2,3,bright)
        line(white,8,6,8,9)
    elif r == 4:
        line(low,2,6,5,6,8,9,13,9)
        line(lit,2,7,5,7,8,10,13,10)
        for x,y in corners:
            box(x-1,y-1,x+1,y+1,deep)
            box(x-1,y-1,x,y,STEEL)
            d.point((x-1,y-1),SILVER)
    elif r == 5:
        for x,y in [(7,2),(11,3),(12,7),(11,11),(7,12),(3,11),(2,7),(3,3)]:
            box(x,y,x+1,y+1,GOLD)
        for i,k in [(3,BRASS),(4,GOLD),(5,deep),(6,lit)]:
            d.ellipse((i,i,15-i,15-i),k)
        box(7,7,8,8,white)
        line(CREAM,6,4,9,4)
    elif r == 6:
        for i,k in [(2,deep),(3,white),(4,low),(5,bright)]:
            d.ellipse((i,i,15-i,15-i),k)
        for x,y in [(7,2),(7,12),(2,7),(12,7),*corners]:
            box(x,y,x+1,y+1,mid)
        diamond(8,7,1,2,lit)
    elif r == 7:
        bevel(1,GOLD,BRASS,mid)
        bevel(2,lit,low,bright)
        star = [(7,2),(9,6),(13,6),(10,9),(11,13),(7,11),(4,13),(5,9),(2,6),(6,6)]
        d.polygon([(x,y+1) for x,y in star],deep)
        d.polygon(star,CREAM)
        diamond(7,8,3,3,GOLD)
        diamond(7,8,1,2,low)
        line(white,11,3,13,3)
        line(white,12,2,12,4)
    elif r == 8:
        for y in (2,11):
            box(1,y,14,y+2,deep)
            box(2,y,13,y+1,BRASS)
            line(GOLD,2,y,12,y)
            for x in (3,12):
                d.point((x,y+1),CREAM)
        for x in (8,11):
            line(lit,x+1,5,x-3,10)
            line(low,x,5,x-4,10)
    elif r == 9:
        bevel(2,low,deep,deep)
        for path in [(2,2,6,5,5,7,8,8,6,11,7,14),(13,2,11,6,8,8,11,9,13,13),(1,11,5,7),(11,6,14,7)]:
            d.line(path,bright,3)
            line(lit,*path)
        diamond(8,8,2,2,white)
        d.rectangle((0,0,15,15), outline=INK)
    elif r == 10:
        for x,y in [(3,7),(12,7),(7,2),(7,12)]:
            diamond(x,y,2,3,low)
        diamond(7,7,4,5,lit)
        diamond(7,7,3,4,mid)
        diamond(7,7,1,2,white)
        for x,y in corners:
            d.point((x,y),CREAM)
    elif r == 11:
        bevel(1,"#ff65cf","#ab0c87",bright)
        bevel(2,lit,low,bright)
        for i in range((c + 1) // 2):
            for x,y in [((4,4),(10,10)),((10,4),(4,10)),((4,7),(10,7))][i]:
                box(x,y,x+1,y+2,deep)
                box(x,y+2,x+1,y+2,white)
        if c%2 == 0:
            box(7,7,8,9,deep)
            box(7,9,8,9,white)
    elif r == 12:
        bevel(1,STEEL,deep,low)
        for y in (2,7):
            for i,k in enumerate((white,lit,bright,mid)):
                line(k,3,y+i+3,7,y+i,8,y+i,12,y+i+3)
        for x in (1,14):
            line(bright,x,5,x,10)
    elif r == 13:
        bevel(1,bright,bright,mid)
        bevel(2,white,lit,low)
        d.polygon([(8,3),(11,3),(8,7),(11,7),(5,13),(7,9),(4,9)],lit)
        line(white,9,4,6,8,9,8,6,11)
        for x,y in [(4,4),(11,11)]:
            d.point((x,y),white)
    elif r == 14:
        bevel(2,mid,low,deep)
        for x,y in corners:
            line(mid,x,y,x+1,y+1)
        line(bright,5,10,5,5,8,3,11,5,11,10,8,12,8,6)
        line(white,5,5,8,3)
        line(lit,8,7,11,5)
    else:
        bevel(1,STEEL,"#19213c",deep)
        for x in (2,13):
            line(CYAN,x,3,x,6)
            line(CYAN,x,9,x,12)
            line(bright,x,7,15-x,7)
        for y in (1,14):
            line(CYAN,6,y,9,y)
        for w,k in [(5,mid),(4,bright),(3,lit),(2,bright),(1,white)]:
            diamond(8,8,w,w+1,k)
    return im


def main():
    atlas = Image.new("RGBA",(112,256))
    proof = Image.new("RGB",(650,880),"#101021")
    draw = ImageDraw.Draw(proof)
    try:
        font = ImageFont.truetype("DejaVuSans.ttf",14)
    except OSError:
        font = ImageFont.load_default()
    for c,label in enumerate("Ruby Ice Gold Mint Violet Coral Socket".split()):
        draw.text((301+52*c,18),label,font=font,fill="#ccdffa",anchor="mm")
    for r,name in enumerate(NAMES):
        y = 38+52*r
        role = BOSSES[r//2] if r%2 else "Minion"
        draw.text((12,y+4),f"{r:02}    ACT {r//2+1}   /   {role}",font=font,
                  fill="#ffc863" if r%2 else "#85b8dc")
        draw.text((12,y+25),name,font=font,fill="white")
        for c in range(7):
            cell = tile(r,c)
            atlas.paste(cell,(16*c,16*r))
            proof.paste(cell.resize((48,48),Image.Resampling.NEAREST),(277+52*c,y))
    atlas.save(ROOT/"block_tiles_16.png")
    proof.save(ROOT/"block_tiles_preview.png")


if __name__ == "__main__":
    main()
