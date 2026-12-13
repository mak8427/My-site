// Original 50 x 70 pixel playing cards. Each suit has its own skyline and ink.
export const cards = {
    'small-town-fever':['Village','Borgo','+120','Smallest 25% by area','25% più piccoli','house',0],
    'neighbor-chain':['Chain Link','Catena','+90','Next to your last find','Accanto all’ultimo','chain',1],
    'frontier-run':['Frontier','Frontiera','+45','Beside a found town','Vicino a uno trovato','flag',2],
    'letter-ladder':['Twins','Gemelli','+0.45×','Repeat the last initial','Stessa iniziale','twins',3],
    'fast-hands':['Lightning','Fulmine','+0.35×','Find within 4.5s','Rispondi entro 4,5 s','bolt',2],
    'border-ring':['Orbit','Orbita','+18','Per found neighbor, max 7','Per vicino trovato, max 7','planet',1],
    crossroads:['Crossroads','Incrocio','+110','At least 3 found neighbors','Almeno 3 vicini trovati','sign',0],
    'back-to-back':['Quick Draw','Lampo','+0.40×','Find within 3s','Rispondi entro 3 s','clock',3],
    'needle-eye':['Needle Eye','Bersaglio','+160','Smallest 10% by area','10% più piccoli','target',2],
    'recovery-line':['Comeback','Riscossa','+90 & +0.25×','First hit after a miss','Dopo un errore','heart',0],
    'long-name':['The Scroll','Pergamena','+75','14 or more letters','Almeno 14 lettere','scroll',3],
    'sharp-vowels':['Short Fuse','Miccia','+65','4 vowels or fewer','Massimo 4 vocali','bomb',2],
    'outer-ring':['Outpost','Avamposto','+85','On the province border','Sul confine provinciale','tower',0],
    'central-hit':['The Core','Nucleo','+70','Away from the border','Lontano dal confine','gem',1],
    'alphabet-climb':['Ascent','Ascesa','+0.30×','Alphabetically higher initial','Iniziale più avanti','peaks',3],
    'island-hop':['Island Hop','Isola','+120','Isolated find after the first','Isolato dopo il primo','island',1]
};

const suits=[
    ['#f66056','#942d53','#ffac68','#69264e','#ff9e92','♥'],
    ['#29dac9','#0d5774','#7bffce','#1e3266','#7fffdc','♣'],
    ['#ffbb36','#c64739','#ffea84','#792c44','#ffda69','♦'],
    ['#ac81fa','#683da5','#ffacf0','#402f77','#e1b4ff','♠']
];
const black='#211733', paper='#fff1cb', white='#fffdef', gold='#ffdc53', red='#ef4756', blue='#5dd9f5';
export const tint=id=>suits[cards[id][6]][4];

function art(symbol,p,q,o) {

    function box(x,y,w,h,c=black) {o.fillStyle=c;o.fillRect(x,y,w,h)}
    function disk(x,y,r,c) {
        for(let i=-r;i<=r;i++){
            const l=Math.round(Math.sqrt(r*r-i*i));
            box(x-l,y+i,2*l+1,1,c);
        }
    }
    function line(x,y,a,b,w,c) {
        const d=Math.max(Math.abs(x-a),Math.abs(y-b));
        for(let i=0;i<=d;i++) box(Math.round(x+(a-x)*i/d),Math.round(y+(b-y)*i/d),w,w,c);
    }
    function star(x,y,c) {box(x-2,y,5,1,c);box(x,y-2,1,5,c)}
    function peak(x,y,h,c) {
        for(let i=0;i<h;i++){
            box(x-i,y+i,2*i+1,1,i<5?white:c);
            box(x,y+i,i+1,1,i<5?blue:q);
        }
    }
    if(symbol==='house'||symbol==='tower') {
        disk(30,26,8,gold);
        peak(16,33,12,q);
        box(14,32,22,17); box(16,33,18,14,paper);
        box(28,33,6,14,'#de9762');
        if(symbol==='house'){
            box(29,23,5,10);
            for(let i=0;i<13;i++){
                box(24-i,21+i,2*i+3,1);
                if(i>2)box(26-i,21+i,2*i-1,1,red);
            }
        } else {
            box(13,25,24,10);box(15,27,20,6,paper);
            for(const x of [13,22,31])box(x,21,6,7);
            box(24,14,2,9);box(26,14,8,5,gold);
        }
        box(21,38,7,10);box(29,37,3,5); box(17,37,2,5);
    }
    if(symbol==='chain') {
        for(const [x,y] of [[19,41],[30,29]]) {
            disk(x,y,10,black);disk(x,y,8,gold);disk(x,y,5,black);disk(x,y,3,q);
            box(x-6,y-5,4,2,white);
        }
        line(18,39,29,28,5,black);line(19,40,30,29,3,gold);
    }
    if(symbol==='flag'||symbol==='peaks'){
        peak(31,32,14,blue);peak(21,27,17,blue);
        if(symbol==='flag'){
            box(19,14,2,14);box(21,14,12,8);box(21,15,10,5,red);box(21,16,6,1,white);
        } else {
            box(23,16,4,10,gold);line(18,20,24,14,3,gold);line(25,14,31,20,3,gold);
        }
    }
    if(symbol==='twins'){
        for(const x of [12,25]){
            disk(x+6,30,7,black); box(x-1,30,15,15);box(x+1,29,11,13,white);disk(x+6,30,5,white);
            box(x+3,30,2,5);box(x+8,30,2,5);box(x+1,42,3,3,p);box(x+9,42,3,3,p);
        }
    }
    if(symbol==='bolt'){
        for(let i=0;i<19;i++) {
            box(25-i,16+i,14,1);box(12+i,53-i,14,1);
            if(i>2){box(26-i,16+i,9,1,gold);box(16+i,53-i,9,1,gold)}
        }
        box(18,32,14,6,gold);line(26,20,15,31,2,white);
    }
    if(symbol==='planet'){
        disk(25,34,13,black); disk(25,34,11,blue);disk(28,36,8,p);
        line(10,41,38,27,4,black);line(10,42,38,28,2,gold);
        box(17,28,6,2,white);box(20,25,4,2,white);disk(34,17,3,paper);
    }
    if(symbol==='sign'){
        box(22,18,6,33);box(23,19,3,31,paper);
        for(let i=0;i<11;i++){
            const d= Math.abs(i-5);
            box(10,22+i,30-d,1);box(10+d,34+i,30-d,1);
            if(d<4){box(12,22+i,25-d,1,gold);box(13+d,34+i,25-d,1,red)}
        }
        box(16,26,11,2);box(21,38,12,2);
    }
    if(symbol==='clock'||symbol==='target') {
        if(symbol==='clock'){box(21,15,8,7);box(23,16,4,4,gold)}
        disk(25,35,15,black);disk(25,35,13,symbol==='clock'?gold:red);disk(25,35,10,white);
        if(symbol==='clock'){
            box(24,26,3,11);line(25,35,31,38,2,black);disk(25,35,2,red);
        } else {
            disk(25,35,7,red);disk(25,35,4,white);disk(25,35,2,red);
            line(24,34,38,20,3,black);box(35,19,5,6,gold);
        }
    }
    if(symbol==='heart'){
        disk(18,30,9,black);disk(31,30,9,black);
        for(let i=0;i<17;i++)box(9+i,33+i,32-2*i,1);
        disk(18,30,7,red);disk(31,30,7,red);
        for(let i=0;i<13;i++)box(12+i,33+i,26-2*i,1,red);
        box(15,25,6,3,white);box(13,28,3,4,white);box(22,32,6,2,white);
    }
    if(symbol==='scroll'){
        box(15,23,20,24);box(17,25,16,20,paper);
        for(const y of [20,43]){box(12,y,26,7);box(14,y+2,22,3,gold)}
        for(const y of [30,34,38])box(19,y,y===38?7:12,2,q);
    }
    if(symbol==='bomb'){
        line(24,27,34,17,3,black);box(20,22,10,9);disk(24,38,12,black);disk(22,36,8,'#554978');
        box(17,31,7,3,white);box(16,34,3,3,white);star(36,16,white);star(32,18,gold);
    }
    if(symbol==='gem'){
        for(let i=0;i<25;i++){
            const d=i<8?8+i:Math.max(0,16-i+8);
            box(25-d,i+23,2*d+1,1);
            if(i>1&&d>2){box(27-d,i+23,2*d-3,1,blue);box(25,i+23,d-1,1,q)}
        }
        line(12,31,38,31,2,black);line(18,27,24,43,2,white);
    }
    if(symbol==='island'){
        disk(31,25,7,gold);box(9,43,32,5,blue);box(13,41,24,5,gold);
        line(24,40,20,26,4,black);line(25,40,21,26,2,'#be6645');
        for(const [x,y] of [[9,28],[12,20],[22,17],[34,23],[32,31]]){
            line(20,25,x,y,4,black);line(21,26,x+1,y+1,2,'#7bea72');
        }
    }
    star(12,18,white);star(38,51,gold);
}

const suitCache = new Array(suits.length);
const faceCache = new Map();

function suitBackdrop(suit) {
    if (suitCache[suit]) return suitCache[suit];
    const [main,dark,shine,deep]=suits[suit];
    const canvas=document.createElement('canvas');
    canvas.width=50;canvas.height=70;
    const c=canvas.getContext('2d');
    const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
    function frame(inset,col) {
        rect(inset+2,inset,46-inset*2,70-inset*2,col);
        rect(inset,inset+2,50-inset*2,66-inset*2,col);
    }
    frame(0,black);frame(1,paper);frame(3,dark);frame(4,shine);
    for(let y=5;y<65;y++) for(let x=5;x<45;x++) {
        const a=Math.sin(Math.atan2(y-35,x-25)*13);
        const t=Math.hypot(y-35,x-25);
        rect(x,y,1,1,t<19?(a<0?main:shine):a<0?deep:dark);
    }
    suitCache[suit]=canvas;
    return canvas;
}

function renderCard(id) {
    const [, , , , ,symbol,suit]=cards[id];
    const [main,dark,shine,, ,mark]=suits[suit];
    const canvas=document.createElement('canvas');
    canvas.width=50;canvas.height=70;
    const c=canvas.getContext('2d');
    c.drawImage(suitBackdrop(suit),0,0);
    const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
    art(symbol,main,dark,c);
    for(let i=0;i<2;i++){
        rect(2,2,11,12,paper);
        c.fillStyle=dark; c.font='bold 11px serif';c.textAlign='center';c.fillText(mark,7,12);
        rect(39,7,3,3,shine);rect(6,50,2,2,paper);
        c.translate(50,70);c.rotate(Math.PI);
    }
    return canvas;
}

export function cardFace(id) {
    let cached=faceCache.get(id);
    if(!cached) {
        cached=renderCard(id);
        faceCache.set(id,cached);
    }
    const canvas=document.createElement('canvas');
    canvas.width=50;canvas.height=70;
    canvas.getContext('2d').drawImage(cached,0,0);
    const el=document.createElement('span');
    el.className='card'; el.setAttribute('aria-hidden','true');el.append(canvas);
    return el;
}
