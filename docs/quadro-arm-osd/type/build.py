"""Rebuild QUADRO OSD from the hand-drawn dot matrices, using fontTools.
No runtime dependencies. One point in the grid is 100 font units.
An ordinary character is eight pixels tall plus room for marks on both sides.
"""
from pathlib import Path
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

# Hexadecimal row masks, top to bottom. Start with a narrow, square FPV
# alphabet and add matching Cyrillic letters, including Belarusian.
masks = {}
def put(letters, rows):
    matrix = [int(x, 16) for x in rows.split()] if isinstance(rows,str) else rows
    for letter in letters: masks[letter] = matrix
for line in """
0 f 9 9 9 9 9 9 f
1 1 3 1 1 1 1 1 1
2 1f 11 1 3 6 c 18 1f
3 f 9 1 3 1 1 9 f
4 2 6 a 12 12 1f 2 2
5 f 8 8 f 1 1 9 f
6 f 8 8 f 9 9 9 f
7 1f 1 2 2 4 4 8 8
8 f 9 9 f 9 9 9 f
9 f 9 9 f 1 1 1 f
AА 6 9 9 9 f 9 9 9
BВ e 9 9 e e 9 9 e
CС f 9 8 8 8 8 9 f
D e 9 9 9 9 9 9 e
EЕ 1f 10 10 1c 10 10 10 1f
F 1f 10 10 1c 10 10 10 10
G f 9 8 8 b 9 9 f
HН 9 9 9 f 9 9 9 9
IІ 1 1 1 1 1 1 1 1
J 1 1 1 1 1 9 9 f
KК 11 12 14 18 18 14 12 11
L 8 8 8 8 8 8 8 f
MМ 21 33 3f 2d 21 21 21 21
N 9 9 d f b 9 9 9
OО 6 9 9 9 9 9 9 6
PР e 9 9 e 8 8 8 8
Q c 12 12 12 12 12 16 e 1
R e 9 9 9 e a 9 9
S f 9 8 4 2 1 9 f
TТ 1f 4 4 4 4 4 4 4
U 9 9 9 9 9 9 9 f
V 9 9 9 9 9 9 f 6
W 21 21 21 21 2d 2d 1e 12
XХ 21 33 12 c c 12 33 21
Y 11 11 11 e 4 4 4 4
Z 1f 1 3 6 c 18 10 1f
Б f 8 8 e 9 9 9 e
Г f 8 8 8 8 8 8 8
Д e a a a a a 1f 11
Ж 49 49 2a 1c 1c 2a 49 49
З e 1 1 6 1 1 1 e
И 11 11 13 15 15 19 11 11
Л 7 5 5 5 5 5 5 9
П f 9 9 9 9 9 9 9
У 11 11 11 11 b 5 1 e
Ф 8 3e 49 49 49 3e 8 8
Ц 12 12 12 12 12 12 1f 1
Ч 9 9 9 9 7 1 1 1
Ш 49 49 49 49 49 49 49 7f
Щ 92 92 92 92 92 92 ff 1
Ъ 18 8 8 e 9 9 9 e
Ы 21 21 21 39 25 25 25 39
Ь 8 8 8 e 9 9 9 e
Э e 1 1 7 1 1 1 e
Ю 4e 51 51 71 51 51 51 4e
Я 7 9 9 9 7 5 9 9
- 0 0 0 0 1f 0 0 0
–— 0 0 0 0 7f 0 0 0
_ 0 0 0 0 0 0 0 3f
+ 0 0 4 4 1f 4 4 0
: 1 1 0 0 0 0 1 1
; 1 1 0 0 0 0 1 1 2
. 0 0 0 0 0 0 3 3
, 0 0 0 0 0 0 3 3 2
! 1 1 1 1 1 0 1 1
? e 11 11 1 2 4 0 4
/ 1 1 2 4 8 10 10 20
% 31 32 2 4 8 10 13 23
° 6 9 9 6 0 0 0 0
# a a 1f a a 1f a a
$ 4 f 14 e 5 5 1e 4
& c 12 10 8 14 15 12 d
* 0 11 a 4 1f 4 a 11
= 0 1f 0 0 0 1f 0 0
( 1 2 4 4 4 4 2 1
) 4 2 1 1 1 1 2 4
[ 7 4 4 4 4 4 4 7
] 7 1 1 1 1 1 1 7
< 1 2 4 8 8 4 2 1
> 8 4 2 1 1 2 4 8
@ 3e 41 5d 55 55 5f 40 3e
^ 4 a 11 0 0 0 0 0
| 1 1 1 1 1 1 1 1
{ 3 2 2 4 4 2 2 3
} 6 2 2 1 1 2 2 6
~ 0 0 0 9 16 0 0 0
• 0 0 0 7 7 7 0 0
· 0 0 0 0 3 0 0 0
'’ 1 1 1 0 0 0 0 0
" 5 5 5 0 0 0 0 0
← 0 8 10 20 7f 20 10 8
→ 0 8 4 2 7f 2 4 8
↑ 8 1c 2a 49 8 8 8 8
↓ 8 8 8 8 49 2a 1c 8
""".strip().splitlines():
    letters,rest=line.split(' ',1)
    put(letters,rest)
put(chr(96),'2 1 0 0 0 0 0 0')
put(chr(92),'20 20 10 8 4 2 2 1')
put('Ё',[10,0]+masks['Е'])
put('Й',[10,4]+masks['И'])
put('Ў',[10,4]+masks['У'])
for char in list(masks):
    if char.isupper(): put(char.lower(), masks[char])
# Compact units below the cap line. Cyrillic and Latin equivalents share shapes.
put('м', '0 0 11 1b 15 11 11 11')
put('m', '0 0 36 49 49 49 49 49')
put('kк', '0 0 9 a c c a 9')
put('h', '8 8 e 9 9 9 9 9')
put('pр', '0 0 e 9 9 9 e 8 8 8')
put('tт', '0 0 1f 4 4 4 4 4')
put('s', '0 0 f 8 c 3 1 f')
put('cс', '0 0 f 8 8 8 8 f')
put('г','0 0 f 8 8 8 8 8')
put('ч','0 0 9 9 9 7 1 1')
put('f','3 4 4 e 4 4 4 4')
put(' ','0')
put('\u00a0','0')
put('−',masks['-'])
put('×','0 0 11 a 4 a 11 0')
put('…','0 0 0 0 0 0 0 55')
put('□','1f 11 11 11 11 11 11 1f')
put('«','0 0 9 12 24 12 9 0')
put('»','0 0 24 12 9 12 24 0')
# Private-use flight symbols. A seven-level battery occupies one position.
icons = [
 '38 10 7c 92 91 91 89 82 44 38', # timer
 '38 44 82 85 89 91 82 fe', # speed
 '08 1c 3e 7f 08 08 08 08 7f', # alt
 '10 38 7c fe 1ff ee ee ee ee', # home
 '08 18 30 3c 7c 18 10 20', # voltage
 '1 1 5 5 15 15 55 55', # throttle
 '7e 49 5b 7e 40 40 40 40', # flag
 '08 1c 3e 7f 7f 7f 63 41', # heading
 '08 1c 2a 08 08 08 2a 1c 08', # vario
 '10 38 38 6c 6c d6 c6 183 1bb 1ff', # warning
 '20 20 20 20 20 7ff 20 20 20 20 20', # cross
]
for i,r in enumerate(icons): put(chr(0xe000+i),r)
for i in range(7): put(chr(0xe010+i),[0x1c,0x7f]+[0x41]*(8-round(8*i/6))+[0x7f]*(round(8*i/6)+1))

def shape(c):
    rows=masks[c]
    width=max(rows).bit_length()
    icon=ord(c)>=0xe000
    advance=12 if icon else max(8,width+1)
    x0=(advance-width)/2
    top=round(4+len(rows)/2) if icon else 10 if c.upper() in 'ЁЙЎ' else 8
    if c == "+": top=8.5
    if c == chr(0xe00a): top=9.5
    # Merge matching neighbouring runs into single outlines. Avoid internal
    # antialias seams when the UI is scaled to a fractional device pixel.
    segments=set()
    for j,row in enumerate(rows):
        for i in range(width):
            if row & (1<<(width-1-i)):
                x=x0+i
                y=top-j
                points=[(x,y),(x+1,y),(x+1,y-1),(x,y-1),(x,y)]
                for a,b in zip(points,points[1:]):
                    if (b,a) in segments: segments.remove((b,a))
                    else: segments.add((a,b))
    pen=TTGlyphPen(None)
    def pt(p):return (int(p[0]*100),int(p[1]*100))
    while segments:
        a,b=min(segments)
        points=[a]
        while True:
            segments.remove((a,b))
            if b==points[0]: break
            dx,dy=b[0]-a[0],b[1]-a[1]
            for vx,vy in [(dy,-dx),(dx,dy),(-dy,dx)]:
                to=(b[0]+vx,b[1]+vy)
                if (b,to) in segments:break
            else: raise ValueError(c)
            if (vx,vy)!=(dx,dy): points.append(b)
            a,b=b,to
        pen.moveTo(pt(points[0]))
        for point in points[1:]: pen.lineTo(pt(point))
        pen.closePath()
    return pen.glyph(), (advance*100,int(x0*100) if width else 0)

if __name__=='__main__':
    dest=Path(__file__).with_name('quadro-osd.woff')
    font=FontBuilder(1200,isTTF=True)
    font.font['head'].fontRevision=1.0
    font.font['head'].flags=3
    table={ord(c):'uni%04X'%ord(c) for c in sorted(masks)}
    allnames={'.notdef':'□',**{v:chr(k) for k,v in table.items()}}
    font.setupGlyphOrder(list(allnames))
    font.setupCharacterMap(table)
    pairs={name:shape(c) for name,c in allnames.items()}
    font.setupGlyf({k:v[0] for k,v in pairs.items()})
    font.setupHorizontalMetrics({k:v[1] for k,v in pairs.items()})
    font.setupHorizontalHeader(ascent=1000,descent=-200)
    font.setupNameTable({'familyName':'QUADRO OSD','styleName':'Regular','uniqueFontIdentifier':'QUADRO-OSD-1.0','fullName':'QUADRO OSD Regular','psName':'QUADROOSD-Regular','version':'Version 1.0'})
    font.setupOS2(version=4,sTypoAscender=1000,sTypoDescender=-200,usWinAscent=1000,usWinDescent=200,sCapHeight=800,sxHeight=600,fsSelection=0xC0)
    font.setupPost()
    font.setupMaxp()
    font.font.recalcTimestamp=False
    font.font['head'].created=font.font['head'].modified=3869769600
    font.font.flavor='woff'
    font.save(dest)
    print(dest,len(TTFont(dest).getBestCmap()),'characters')
