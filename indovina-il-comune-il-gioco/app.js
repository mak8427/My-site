import { beginReplay } from './js/ranked-run.js';
import { normalizeGuess, formatElapsed } from './js/normalize.js';
import { createEmptyState, restoreState, registerCorrectGuess, registerMiss, registerHint, completeIfNeeded, surrenderRun, getElapsedMs } from './js/game-state.js';
import { scoreGuess, getLiveMultiplier, getLiveStreak } from './js/scoring.js';
import { MAX_HINT_LEVEL, getHintCost, buildNameMask, buildTerritoryDossier, hintTierLabel } from './js/hints.js';
import { cards, cardFace, tint } from './js/cards.js';
import { restoreDeck, draws, draw, resolve, interval } from './js/deck.js';
import * as store from './js/storage.js';

const $ = id=>document.getElementById(id);
const dialog=document.querySelector('dialog');
const input=$('guess');
const $board=$('board'),$loading=$('loading'),$score=$('score'),$mult=$('mult'),$streak=$('streak'),$time=$('time');
const $found=$('found'),$bar=$('bar'),$best=$('best'),$log=$('log'),$deck=$('deck'),$draw=$('draw'),$stock=$('stock'),$until=$('until');
const $submit=$('submit'),$ranking=$('ranking'),$feedback=$('feedback'),$hand=$('hand'),$provinceName=$('province-name'),$provinceFlag=$('province-flag'),$mapCaption=$('map-caption'),$hintBox=$('hint-box'),$burst=$('burst');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const coarsePointer=matchMedia('(pointer:coarse)');
let lang=store.loadLanguage(navigator.language.startsWith('it')?'it':'en')==='it'?1:0;
const t=(en,it)=>lang?it:en;
const local=pair=>pair.split('|')[lang];
const fmt=v=>v.toLocaleString(t('en-US','it-IT'));

const DEFAULT_PROVINCE={
    provinceCode:'001',country:'it',kind:'municipalities',label:'Torino',sigla:'TO',slug:'torino',
    assets:{
        metadata:'./data/provinces/001-torino/municipalities.json',
        municipalities:'./data/provinces/001-torino/municipalities.geojson',
        outline:'./data/provinces/001-torino/outline.geojson',
        aliases:'./data/provinces/001-torino/aliases.json'
    }
};

const KIND_COPY={
    municipalities:{
        placeholder:['Name a municipality…','Scrivi un comune…'],
        prompt:['How many towns can you name?','Quanti comuni conosci?'],
        foundTitle:['Found towns','Comuni trovati'],
        listBtn:['Found list','Elenco comuni'],
        complete:['Province complete!','Provincia completata!'],
        miss:['No match in ','Nessun comune a '],
        unit:[' finds',' comuni']
    },
    regions:{
        placeholder:['Name a region…','Scrivi una regione…'],
        prompt:['How many regions can you name?','Quante regioni conosci?'],
        foundTitle:['Found regions','Regioni trovate'],
        listBtn:['Found list','Elenco regioni'],
        complete:['Italy complete!','Italia completata!'],
        miss:['No match in ','Nessuna regione in '],
        unit:[' regions',' regioni']
    },
    states:{
        placeholder:['Name a state…','Scrivi uno stato…'],
        prompt:['How many states can you name?','Quanti stati conosci?'],
        foundTitle:['Found states','Stati trovati'],
        listBtn:['Found list','Elenco stati'],
        complete:['Country complete!','Paese completato!'],
        miss:['No match in ','Nessuno stato in '],
        unit:[' states',' stati']
    },
    counties:{
        placeholder:['Name a county…','Scrivi una contea…'],
        prompt:['How many counties can you name?','Quante contee conosci?'],
        foundTitle:['Found counties','Contee trovate'],
        listBtn:['Found list','Elenco contee'],
        complete:['State complete!','Stato completato!'],
        miss:['No match in ','Nessuna contea in '],
        unit:[' counties',' contee']
    },
    districts:{
        placeholder:['Name a district (Kreis)…','Scrivi un distretto (Kreis)…'],
        prompt:['How many districts can you name?','Quanti distretti conosci?'],
        foundTitle:['Found districts','Distretti trovati'],
        listBtn:['Found list','Elenco distretti'],
        complete:['State complete!','Land completato!'],
        miss:['No match in ','Nessun distretto in '],
        unit:[' districts',' distretti']
    }
};
const kindCopy=()=>KIND_COPY[current?.kind||'municipalities']||KIND_COPY.municipalities;

const DE_SEARCH_EXTRAS={
    'de-by':'bavaria baviera',
    'de-ni':'lower saxony bassa sassonia',
    'de-nw':'north rhine westphalia nrw renania',
    'de-he':'hesse assia',
    'de-rp':'rhineland palatinate renania palatinato',
    'de-sn':'saxony sassonia',
    'de-st':'saxony anhalt sassonia anhalt',
    'de-th':'thuringia turingia thueringen',
    'de-bw':'baden wuerttemberg'
};

let current,state,entries,answers,provinces,bestScore,bestTime,busy=false,mapReady=false;
let found=new Set();
let selectedCode=null;
let sound=false,audio;
let board=null,boardPromise=null,scoresModule=null;
let tickTimer=0;

const CACHE_LIMIT=10;
const metaCache=new Map();
const mapCache=new Map();
function cacheSet(cache,key,value) {
    if(cache.has(key)) cache.delete(key);
    cache.set(key,value);
    if(cache.size>CACHE_LIMIT) cache.delete(cache.keys().next().value);
}

function getBoard() {
    boardPromise??=import('./js/map-controller.js').then(({Board})=>new Board($('map'),selectTile,caption));
    return boardPromise;
}

const icons={
    plus:'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z',
    minus:'M3 10h18v4H3z',
    center:'M3 3h7v3H6v4H3zm11 0h7v7h-3V6h-4zM3 14h3v4h4v3H3zm15 0h3v7h-7v-3h4zM10 10h4v4h-4z',
    cup:'M5 2h14v2h4v8h-3v2h-4v2h-2v3h5v3H5v-3h5v-3H8v-2H4v-2H1V4h4zm0 5H3v3h2v2h2V9H5zm14 0v2h-2v3h2v-2h2V7z',
    clock:'M6 2h12v2h3v3h2v10h-2v3h-3v2H6v-2H3v-3H1V7h2V4h3zm1 3v2H5v10h2v2h10v-2h2V7h-2V5zm3 2h3v5h4v3h-7z',
    audio:'M1 9h4V7h3V5h2V3h2v18h-2v-2H8v-2H5v-2H1zM15 7h2v2h2v6h-2v2h-2zm4-4h2v3h2v12h-2v3h-2z',
    silent:'M1 9h4V7h3V5h2V3h2v18h-2v-2H8v-2H5v-2H1zM14 8h3v2h3V8h3v3h-2v2h2v3h-3v-2h-3v2h-3v-3h2v-2h-2z',
    search:'M5 2h9v2h3v3h2v7h-2v2h2v2h2v2h2v3h-5v-2h-2v-2h-2v-2H5v-2H2V5h3zm1 3v2H5v6h2v1h6v-2h2V7h-2V5z',
    theme:'M4 4h16v2h3v12h-3v2H4v-2H1V6h3zm1 3v10h14V7zm2 2h4v6H7zm6 0h4v6h-4z'
};
function icon(id,key=id) {
    $(id).innerHTML='<svg class="icon" aria-hidden="true" fill-rule="evenodd" viewBox="0 0 24 24"><path d="'+icons[key]+'"/></svg>';
}
for(const id of ['center','clock','cup','search','theme','plus','minus']) icon(id);
icon('audio','silent');
icon('trophy','cup');

function backdrop() {
    let seed=903;
    const random=()=>((seed=seed*16807%2147483647)/2147483647);
    let purple='',blue='';
    for(let i=0;i<34;i++){
        const d=i*19;
        purple+='M-50 '+(395+d)+' C330 '+(134+d)+' 205 '+(820+d)+' 638 '+(626+d)+' S1260 '+(270+d)+' 1550 '+(694+d);
        blue+='M220 '+(-570+d)+' Q530 '+(-25+d)+' 930 '+(-446+d)+' T1510 '+(-250+d);
    }
    const stars=[['','',''],['','','']];
    const opacities=['.35','.58','.80'];
    const fills=['#dcd5ff','#ffe99a'];
    for(let i=0;i<285;i++){
        const x=Math.round(random()*1440),y=Math.round(random()*900);
        const op=random();
        const bucket=op<.33?0:op<.66?1:2;
        const c=i%3?0:1;
        stars[c][bucket]+=i%14
            ? 'M'+x+' '+y+'h2v2h-2z'
            : 'M'+(x-1)+' '+(y-6)+'h2v4h2v1h3v2h-3v2h-1v3h-2v-3h-2v-1h-3v-2h4v-2h1z';
    }
    let shapes='<path d="'+purple+'" stroke="#ad97ef" opacity=".072" fill="none"/>'+
        '<path d="'+blue+'" stroke="#95b9fc" opacity=".055" fill="none"/>';
    for(let c=0;c<2;c++) for(let b=0;b<3;b++) {
        if(stars[c][b]) shapes+='<path d="'+stars[c][b]+'" fill="'+fills[c]+'" opacity="'+opacities[b]+'"/>';
    }
    $('sky').innerHTML='<svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+shapes+'</svg>';
}
backdrop();

function play(...notes) {
    if(!sound||!window.AudioContext) return;
    audio??=new AudioContext();
    if(audio.state==='suspended') audio.resume();
    notes.forEach((f,i)=>{
        const osc=audio.createOscillator(),gain=audio.createGain(),start=audio.currentTime+i*.065;
        osc.type='triangle';osc.frequency.value=f;
        gain.gain.setValueAtTime(.14,start);
        gain.gain.exponentialRampToValueAtTime(.0001,start+.25);
        osc.connect(gain).connect(audio.destination);
        osc.start(start);osc.stop(start+.26);
    });
}
function animate(el,frames,duration=320,delay=0) {
    if(el&&!reduced.matches) el.animate(frames,{duration,delay,fill:'backwards',easing:'cubic-bezier(.15,.76,.35,1)'});
}
function label(id,text) {
    const el=$(id);
    el.setAttribute('aria-label',text);
    if(id!=='guess') el.title=text;
}
function copy() {
    document.documentElement.lang=t('en','it');
    document.querySelectorAll('[data-label]').forEach(el=>el.textContent=local(el.dataset.label));
    $('language').textContent=t('IT','EN');
    const kc=kindCopy();
    input.placeholder=kc.placeholder[lang];
    label('guess',input.placeholder);
    label('language',t('IT · Italiano','EN · English'));
    $('console').setAttribute('aria-label',t('Score','Punti'));
    $('cards').setAttribute('aria-label',t('Cards','Carte'));
    label('theme',t('Change table colour','Cambia colore del tavolo'));
    label('ranking',t('Leaderboard','Classifica'));
    label('help',t('How to play','Come si gioca'));
    label('audio',t('Sound','Audio'));
    label('center',t('Reset map','Ripristina mappa'));
    label('plus',t('Zoom in','Ingrandisci'));
    label('minus',t('Zoom out','Riduci'));
    label('close',t('Close','Chiudi'));
    label('map',t('Map. Arrows rotate, + and − zoom. Home resets.','Mappa. Frecce per ruotare, + e − per lo zoom. Home per ripristinare.'));
    if(current&&state) render();
}

function feedback(message,kind='') {
    $feedback.textContent=message;
    $feedback.className=kind;
}
function caption(code) {
    const town=entries?.get(code);
    const lvl=town&&state?.hints?.[code]?state.hints[code]:0;
    const revealed=found.has(code)||Boolean(state?.surrendered);
    const labelText=town ? (revealed?town.officialName:(lvl>0?buildNameMask(town.officialName,lvl):'???')) : '';
    $mapCaption.textContent=town ?
        labelText+' · '+town.areaKm2.toFixed(1)+' km² · '+town.baseChips+' '+t('chips','fiches') :
        (coarsePointer.matches?t('Drag to rotate · Pinch to zoom','Trascina per ruotare · Pizzica per lo zoom'):
        t('Drag to rotate · Scroll to zoom','Trascina per ruotare · Scorri per lo zoom'));
}
function renderHintBox() {
    if(!$hintBox) return;
    if(!selectedCode||!state||!entries||found.has(selectedCode)||state.completedAt) {
        $hintBox.hidden=true;
        $hintBox.replaceChildren();
        return;
    }
    const town=entries.get(selectedCode);
    if(!town) {
        $hintBox.hidden=true;
        $hintBox.replaceChildren();
        return;
    }
    const level=state.hints?.[selectedCode]||0;
    const nextLevel=level+1;
    const cost=nextLevel<=MAX_HINT_LEVEL?getHintCost(town,nextLevel,state.hintsUsed||0):0;
    const canAfford=nextLevel<=MAX_HINT_LEVEL&&state.score>=cost;
    const comboActive=getLiveStreak(state)>0;

    const head=document.createElement('div');
    head.className='hint-head';
    const mask=document.createElement('strong');
    mask.className='hint-mask';
    mask.textContent=level>0?buildNameMask(town.officialName,level):t('Unknown place','Luogo sconosciuto');
    const meta=document.createElement('span');
    meta.className='hint-meta';
    meta.textContent=town.areaKm2.toFixed(1)+' km² · '+town.baseChips+' '+t('chips','fiches');
    const dismiss=document.createElement('button');
    dismiss.type='button';
    dismiss.className='hint-close';
    dismiss.setAttribute('aria-label',t('Close hint','Chiudi indizio'));
    dismiss.textContent='×';
    dismiss.onclick=()=>{selectedCode=null;if(board&&mapReady)board.focus(null);renderHintBox();caption()};
    head.append(mask,meta,dismiss);

    const nodes=[head];
    if(level>=3) {
        const dossier=document.createElement('div');
        dossier.className='hint-dossier';
        for(const fact of buildTerritoryDossier(town,entries,found,lang)) {
            const chip=document.createElement('span');
            chip.textContent=fact;
            dossier.append(chip);
        }
        nodes.push(dossier);
    }

    const foot=document.createElement('div');
    foot.className='hint-foot';
    if(nextLevel<=MAX_HINT_LEVEL) {
        const btn=document.createElement('button');
        btn.type='button';
        btn.className='key yellow hint-buy';
        btn.disabled=!canAfford;
        const tierName=hintTierLabel(nextLevel,lang);
        btn.textContent=`${t('Hint','Indizio')} ${nextLevel}/${MAX_HINT_LEVEL} · ${tierName} (−${fmt(cost)})`;
        btn.onclick=()=>buyHint(selectedCode);
        foot.append(btn);
        const note=document.createElement('small');
        note.className='hint-note';
        if(!canAfford) {
            note.textContent=t(`Need ${fmt(cost)} pts`,`Servono ${fmt(cost)} pt`);
        } else if(comboActive) {
            note.textContent=t('Resets streak','Azzera la serie');
        } else if(state.hintsUsed>0) {
            note.textContent=t(`Hints used: ${state.hintsUsed}`,`Indizi usati: ${state.hintsUsed}`);
        }
        if(note.textContent) foot.append(note);
    } else {
        const done=document.createElement('small');
        done.className='hint-done';
        done.textContent=t('All 4 hints revealed — type the name!','Tutti i 4 indizi svelati — scrivi il nome!');
        foot.append(done);
    }
    nodes.push(foot);
    $hintBox.replaceChildren(...nodes);
    $hintBox.hidden=false;
}
function buyHint(code) {
    if(!state||busy||state.completedAt||!entries||found.has(code)) return;
    const town=entries.get(code);
    if(!town) return;
    const level=state.hints?.[code]||0;
    const nextLevel=level+1;
    if(nextLevel>MAX_HINT_LEVEL) return;
    const cost=getHintCost(town,nextLevel,state.hintsUsed||0);
    if(state.score<cost) {
        feedback(t(`You need ${fmt(cost)} points for this hint.`,`Servono ${fmt(cost)} punti per questo indizio.`),'error');
        play(196,147);
        return;
    }
    state.replay?.events.push(['H',code]);
    registerHint(state,{code,level:nextLevel,cost});
    save();stats();caption(code);renderHintBox();
    flash($score);
    // Negative point pop over map tile
    const p=board&&mapReady&&board.scale?board.position(code):{x:$board.clientWidth/2,y:$board.clientHeight/2};
    const w=board&&mapReady&&board.w?board.w:$board.clientWidth;
    $burst.style.left=Math.max(70,Math.min(w-70,p.x))+'px';
    $burst.style.top=Math.max(120,p.y)+'px';
    $burst.textContent='−'+fmt(cost);
    $burst.hidden=false;
    for(const a of $burst.getAnimations())a.cancel();
    clearTimeout(burst.timer);
    animate($burst,[{opacity:0,transform:'translate(-50%,-90%) scale(.7)'},{opacity:1,offset:.2,transform:'translate(-50%,-150%) scale(1.05)'},{opacity:0,transform:'translate(-50%,-180%)'}],900);
    if(reduced.matches) $burst.hidden=true;
    burst.timer=setTimeout(()=>$burst.hidden=true,890);
    feedback(t(`Hint ${nextLevel}/${MAX_HINT_LEVEL}: ${hintTierLabel(nextLevel,0)} (−${fmt(cost)} pts)`,
        `Indizio ${nextLevel}/${MAX_HINT_LEVEL}: ${hintTierLabel(nextLevel,1)} (−${fmt(cost)} pt)`));
    play(440,554);
    if(!coarsePointer.matches&&!input.disabled) input.focus();
}
function selectTile(code) {
    if(busy||!entries||!board||!mapReady) return;
    board.focus(code);
    selectedCode=(code&&!found.has(code))?code:null;
    caption(code);
    renderHintBox();
    if(code) play(392);
}
function save() {store.saveSession(current.provinceCode,state)}
function tick() {
    if (!state) return;
    const now=state.completedAt||Date.now();
    const m='×'+getLiveMultiplier(state,now).toFixed(2);
    const s=String(getLiveStreak(state,now));
    const el=formatElapsed(getElapsedMs(state,now));
    if($mult.textContent!==m) $mult.textContent=m;
    if($streak.textContent!==s) $streak.textContent=s;
    if($time.textContent!==el) $time.textContent=el;
}
function scheduleTick() {
    clearTimeout(tickTimer);
    tickTimer=0;
    if(document.hidden||!state||!state.startedAt||state.completedAt) return;
    const now=Date.now();
    const comboActive=Boolean(state.lastCorrectAt&&now-state.lastCorrectAt<=8200);
    const delay=comboActive?200:Math.max(50,1000-(getElapsedMs(state,now)%1000));
    tickTimer=setTimeout(()=>{tick();scheduleTick()},delay);
}
document.addEventListener('visibilitychange',()=>{
    if(document.hidden){clearTimeout(tickTimer);tickTimer=0}
    else{tick();scheduleTick()}
});
function stats() {
    tick();
    scheduleTick();
    const count=state.foundCodes.length;
    $score.textContent=fmt(state.score);
    $score.classList.toggle('big',state.score>=100000);
    $best.textContent=bestScore?fmt(bestScore.score):'—';
    $found.textContent=count+' / '+entries.size;
    $bar.style.width=count*100/entries.size+'%';
    const kc=kindCopy();
    $log.textContent=state.completedAt?t('Results','Risultati'):kc.listBtn[lang];
    $('restart').textContent=(!state.completedAt&&count>0)?t('Give up','Arrenditi'):t('New run','Nuova partita');
    const pending=state.deck.pending;
    const available=pending||draws(state)>0;
    $deck.classList.toggle('ready',Boolean(available&&!state.completedAt));
    $draw.textContent=state.completedAt?t('Deck','Mazzo'):pending?t('Pick a card','Scegli carta'):available?t('Draw card','Pesca carta'):t('Draw pile','Mazzo');
    $stock.textContent=state.deck.stock.length;
    $stock.title=state.deck.stock.length+t(' cards left',' carte rimaste');
    $until.textContent=state.surrendered?t('Run ended','Terminata'):state.completedAt?t('Run complete','Completata'):pending?t('Swap or discard','Scambia o scarta'):available?
        (draws(state)===1?t('1 draw ready','1 pesca pronta'):draws(state)+t(' draws ready',' pescate pronte')):
        t('Next in ','Mancano ')+(interval-count%interval)+kc.unit[lang];
    input.disabled=busy||Boolean(state.completedAt);
    $submit.disabled=input.disabled;
    $deck.disabled=busy;
    $ranking.disabled=busy||!provinces;
}
function cardRow(id,action) {
    const data=cards[id];
    const row=document.createElement('button');
    row.className='slot';
    row.style.setProperty('--tint',tint(id));
    const text=document.createElement('span');
    text.innerHTML='<b>'+data[lang]+'</b><small><em>'+data[2]+'</em> '+data[3+lang]+'</small>';
    row.append(cardFace(id),text);
    row.onclick=action;
    row.dataset.card=id;
    return row;
}
function hand(deal=false) {
    const rows=state.activeModifiers.map(id=>cardRow(id,()=>inspect(id)));
    $hand.replaceChildren(...rows);
    if(deal&&!reduced.matches) requestAnimationFrame(()=>{
        const start=$deck.getBoundingClientRect();
        const ends=rows.map(row=>row.getBoundingClientRect());
        rows.forEach((row,i)=>{
            const end=ends[i];
            animate(row.querySelector('.card'),[
                {opacity:0,transform:'translate('+(start.left-end.left)+'px,'+(start.top-end.top)+'px) rotate(-18deg) scale(.43)'},
                {opacity:1,offset:.36},
                {transform:'rotate('+(i===1?5:-5)+'deg)'}
            ],480,100*i);
            animate(row.lastElementChild,[{opacity:0},{opacity:1}],220,190+i*100);
        });
    });
}
function render() {
    const kc=kindCopy();
    const country=current.country||'it';
    document.title=current.label+' · Indovina il comune!';
    $provinceName.textContent=current.label;
    if($provinceFlag) $provinceFlag.className='flag '+country;
    input.placeholder=kc.placeholder[lang];
    label('guess',input.placeholder);
    label('province',t('Change country or map','Cambia paese o mappa')+' · '+current.label);
    stats();hand(true);caption();renderHintBox();
    feedback(state.surrendered?t('Run ended — post your score or inspect missed places!','Partita terminata — pubblica i punti o guarda i luoghi mancati!'):state.completedAt?kc.complete[lang]:state.foundCodes.length?
        t('Keep going!','Continua!'):kc.prompt[lang]);
}

function modal(title) {
    $('modal-title').textContent=title;
    $('content').replaceChildren();
    if(!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
    return $('content');
}
function button(text,callback,style='') {
    const b=document.createElement('button');
    b.className='key '+style;b.textContent=text;b.onclick=callback;
    return b;
}
function inspect(id) {
    const data=cards[id];
    const content=modal(data[lang]);
    const big=document.createElement('div');big.className='big-card';
    big.append(cardFace(id));
    const effect=document.createElement('p');
    effect.textContent=data[2]+' '+(data[2].includes('×')?'':t('chips · ','fiches · '))+data[3+lang];
    content.append(big,effect,button(t('Got it','Chiudi'),()=>dialog.close(),'yellow'));
}
function showDeck() {
    if(!state||busy) return;
    if(state.completedAt||(!state.deck.pending&&!draws(state))) {
        const content=modal(t('Draw pile','Mazzo'));
        content.innerHTML='<p>'+t('Earn one draw every five finds. The discard pile is shuffled when the deck runs out.','Ogni cinque comuni trovi una carta. A mazzo esaurito si rimescolano gli scarti.')+'</p><p>'+
            state.deck.stock.length+t(' in deck · ',' nel mazzo · ')+state.deck.spent.length+t(' discarded',' scartate')+'</p>';
        return;
    }
    const fresh=!state.deck.pending;
    draw(state);
    save();stats();
    const content=modal(t('Your draw','Hai pescato'));
    const incoming=cardRow(state.deck.pending,null);
    incoming.disabled=true;incoming.classList.add('incoming');
    if(fresh) {
        play(392,523,659);
        animate(incoming.querySelector('.card'),[{transform:'perspective(450px) rotateY(90deg) scale(.5)'},{transform:'rotate(-5deg)'}],430);
    }
    const desc=document.createElement('p');
    desc.textContent=t('Choose a card to replace, or discard the new one.','Sostituisci una carta della mano o scarta quella nuova.');
    const options=document.createElement('div');
    options.className='choices';
    const finish=i=>{
        state.replay?.events.push([i,state.deck.pending]);
        resolve(state,i);save();stats();hand();dialog.close();play(660,880);
        if(i>=0) flash($hand.children[i]);
    };
    state.activeModifiers.forEach((id,i)=>options.append(cardRow(id,()=>finish(i))));
    content.append(incoming,desc,options,button(t('Discard new card','Scarta la nuova carta'),()=>finish(-1),'red'));
}

function records() {
    const kc=kindCopy();
    const title=state.surrendered
        ? t('Run ended','Partita terminata')
        : (state.completedAt ? kc.complete[lang] : kc.foundTitle[lang]);
    const content=modal(title);
    const info=document.createElement('p');
    info.textContent=current.label+' · '+state.foundCodes.length+' / '+entries.size+' · '+(100*state.foundCodes.length/entries.size).toFixed(1)+'%';
    const statsLine=document.createElement('p');
    statsLine.textContent=t('Score ','Punti ')+fmt(state.score)+' · '+t('Top streak ','Serie max ')+state.longestStreak+' · ×'+state.highestMultiplier.toFixed(2)+' · '+formatElapsed(getElapsedMs(state));
    const best=document.createElement('p');
    best.textContent=t('Best time ','Tempo record ')+(bestTime?formatElapsed(bestTime.elapsedMs):'—')+' · '+t('Best score ','Record ')+(bestScore?fmt(bestScore.score):'—');
    content.append(info,statsLine,best);
    if(provinces) {
        const postLabel=state.score>0&&state.replay
            ? t('Post '+fmt(state.score)+' to Leaderboard','Pubblica '+fmt(state.score)+' in Classifica')
            : t('Leaderboard','Classifica');
        content.append(button(postLabel,ranking,'yellow'));
    }
    if(state.completedAt) content.append(button(t('New run','Nuova partita'),startFreshRun));

    const list=document.createElement('div');list.className='list';
    if(state.surrendered) {
        let showMissed=true;
        const missedCodes=[...entries.keys()].filter(code=>!found.has(code))
            .sort((a,b)=>entries.get(a).officialName.localeCompare(entries.get(b).officialName));
        const tabs=document.createElement('div');
        tabs.className='record-tabs';
        const btnMissed=document.createElement('button');
        btnMissed.type='button';btnMissed.className='key';
        btnMissed.textContent=t(`Missed (${missedCodes.length})`,`Mancati (${missedCodes.length})`);
        const btnFound=document.createElement('button');
        btnFound.type='button';btnFound.className='key';
        btnFound.textContent=t(`Found (${state.foundCodes.length})`,`Trovati (${state.foundCodes.length})`);
        const fillList=()=>{
            btnMissed.setAttribute('aria-pressed',String(showMissed));
            btnFound.setAttribute('aria-pressed',String(!showMissed));
            const codes=showMissed?missedCodes:[...state.foundCodes].reverse();
            list.replaceChildren(...codes.map(code=>
                button(entries.get(code).officialName,()=>{
                    dialog.close();
                    if(board&&mapReady){board.focus(code,true);caption(code)}
                })
            ));
        };
        btnMissed.onclick=()=>{showMissed=true;fillList()};
        btnFound.onclick=()=>{showMissed=false;fillList()};
        tabs.append(btnMissed,btnFound);
        content.append(tabs,list);
        fillList();
    } else {
        for(let i=state.foundCodes.length-1;i>=0;i--) {
            const code=state.foundCodes[i];
            list.append(button(entries.get(code).officialName,()=>{dialog.close();if(board&&mapReady)board.focus(code,true)}));
        }
        content.append(list);
    }
}

function startFreshRun() {
    dialog.close();
    state=createEmptyState();restoreDeck(state);beginReplay(state);
    found.clear();selectedCode=null;
    if(board&&mapReady){board.clearFound();board.focus(null);board.reset()}
    input.value='';save();render();play(523,659,784);
}

function finishBySurrender() {
    if(!state||busy||state.completedAt) return;
    surrenderRun(state);
    selectedCode=null;
    if(state.score>0&&(!bestScore||state.score>bestScore.score)) {
        bestScore={score:state.score,completedAt:state.completedAt};
        store.saveBestScore(current.provinceCode,bestScore);
    }
    save();stats();caption();renderHintBox();
    feedback(t('Run ended — post your score to the leaderboard!','Partita terminata — pubblica il punteggio in classifica!'));
    play(392,330,262);
    if(provinces&&state.score>0&&state.replay) {
        ranking({autoFocus:true,onMissed:records});
    } else {
        records();
    }
}

function restart() {
    if(!state||busy)return;
    const inProgress=!state.completedAt&&state.foundCodes.length>0;
    if(inProgress) {
        const content=modal(t('Give up?','Ti arrendi?'));
        const description=document.createElement('p');
        description.textContent=t(
            `End your run in ${current.label} with ${state.foundCodes.length} / ${entries.size} found and ${fmt(state.score)} pts? You can post your score to the leaderboard and see every missed place.`,
            `Termina la partita a ${current.label} con ${state.foundCodes.length} / ${entries.size} trovati e ${fmt(state.score)} punti? Potrai pubblicare il punteggio in classifica e vedere tutti i luoghi mancati.`
        );
        content.append(
            description,
            button(t(`End & post ${fmt(state.score)} pts`,`Termina e pubblica ${fmt(state.score)} pt`),finishBySurrender,'yellow'),
            button(t('Shuffle & restart','Mescola e ricomincia'),startFreshRun,'red'),
            button(t('Keep playing','Continua'),()=>dialog.close())
        );
        return;
    }
    const content=modal(t('New run?','Nuova partita?'));
    const description=document.createElement('p');
    description.textContent=t('Reset progress in ','Azzera i progressi a ')+current.label+t(' and deal three new cards. Your records stay saved.',' e distribuisci tre nuove carte. I record restano salvati.');
    content.append(description,button(t('Shuffle & restart','Mescola e ricomincia'),startFreshRun,'red'),button(t('Cancel','Annulla'),()=>dialog.close()));
}

function flagIcon(code) {
    const i=document.createElement('i');
    i.className='flag '+code;
    i.setAttribute('aria-hidden','true');
    return i;
}

function countryMenu(onReady) {
    const content=modal(t('Choose a country','Scegli il paese'));
    const intro=document.createElement('p');
    intro.className='country-intro';
    intro.textContent=t('Pick a country and mode to explore in 3D. You can switch anytime from the top bar.','Scegli un paese e una modalità in 3D. Puoi cambiare in qualsiasi momento dalla barra in alto.');
    const grid=document.createElement('div');
    grid.className='country-grid';

    const choose=async (country,targetCode,openPickerKind)=>{
        store.saveCountry(country);
        dialog.close();
        const list=await manifestPromise;
        if(!list) return;
        if(openPickerKind) {
            provincesMenu(country,openPickerKind);
            return;
        }
        const target=list.find(p=>p.provinceCode===targetCode)||list.find(p=>(p.country||'it')===country);
        if(target&&current?.provinceCode!==target.provinceCode) loadProvince(target);
    };

    const specs=[
        {
            code:'it',
            name:t('Italy','Italia'),
            desc:t('20 Regions · 110 Provinces (7,896 Municipalities)','20 Regioni · 110 Province (7.896 Comuni)'),
            actions:[
                [t('20 Regions','20 Regioni'),()=>choose('it','it-regions'),'yellow'],
                [t('Provinces (110)','Province (110)'),()=>choose('it',null,'municipalities'),'']
            ]
        },
        {
            code:'us',
            name:t('United States','Stati Uniti'),
            desc:t('50 States · 3,142 Counties by State','50 Stati · 3.142 Contee per Stato'),
            actions:[
                [t('50 States','50 Stati'),()=>choose('us','us-states'),'yellow'],
                [t('Counties by State','Contee per Stato'),()=>choose('us',null,'counties'),'']
            ]
        },
        {
            code:'de',
            name:t('Germany','Germania'),
            desc:t('16 Bundesländer · Districts (Kreise)','16 Bundesländer · Distretti (Kreise)'),
            actions:[
                [t('16 States','16 Länder'),()=>choose('de','de-states'),'yellow'],
                [t('Districts (Kreise)','Distretti (Kreise)'),()=>choose('de',null,'districts'),'']
            ]
        }
    ];

    for(const c of specs) {
        const card=document.createElement('div');
        card.className='country-card';
        const head=document.createElement('div');
        head.className='country-head';
        const meta=document.createElement('div');
        meta.innerHTML='<b>'+c.name+'</b><small>'+c.desc+'</small>';
        head.append(flagIcon(c.code),meta);
        const actions=document.createElement('div');
        actions.className='country-actions';
        for(const [labelText,cb,style] of c.actions) {
            const b=button(labelText,cb,style);
            b.dataset.countryChoice=c.code;
            actions.append(b);
        }
        card.append(head,actions);
        grid.append(card);
    }
    content.append(intro,grid);
    if(onReady) onReady();
}

function provincesMenu(initialCountry,onlyKind=null) {
    if(!provinces)return;
    let activeCountry=initialCountry||current?.country||'it';
    let kindFilter=onlyKind;
    const content=modal(t('Choose country & map','Scegli paese e mappa'));
    const tabs=document.createElement('div');
    tabs.className='country-tabs';
    tabs.setAttribute('role','group');
    tabs.setAttribute('aria-label',t('Country','Paese'));
    const tabMeta=[
        ['it',t('Italy','Italia')],
        ['us',t('USA','USA')],
        ['de',t('Germany','Germania')]
    ];
    const tabButtons=tabMeta.map(([code,name])=>{
        const b=document.createElement('button');
        b.className='key';
        b.dataset.countryTab=code;
        b.append(flagIcon(code),document.createTextNode(name));
        b.onclick=()=>{
            activeCountry=code;
            kindFilter=null;
            field.value='';
            syncTabs();
            update();
            field.focus();
        };
        tabs.append(b);
        return b;
    });
    const syncTabs=()=>tabButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.countryTab===activeCountry)));

    const field=document.createElement('input');
    const updatePlaceholder=()=>{
        field.placeholder=activeCountry==='us'
            ? t('Search US states or counties (e.g. CA, Texas)…','Cerca stato USA o sigla (es. CA, Texas)…')
            : activeCountry==='de'
            ? t('Search German states (e.g. Bayern, Bavaria, BY)…','Cerca Land tedesco (es. Bayern, Baviera, BY)…')
            : t('Province or abbreviation (e.g. TO, Milano)…','Provincia o sigla (es. TO, Milano)…');
        field.setAttribute('aria-label',field.placeholder);
    };
    const list=document.createElement('div');list.className='list';
    const makeItem=(p,featured=false)=>{
        const b=document.createElement('button');
        b.className='key'+(featured?' featured':'');
        if(current?.provinceCode===p.provinceCode)b.classList.add('current');
        const labelSpan=document.createElement('span');
        labelSpan.textContent=(featured?'★ ':'')+p.label+(featured?'':' · '+p.sigla);
        const countSmall=document.createElement('small');
        countSmall.textContent=p.count;
        b.append(labelSpan,countSmall);
        b.onclick=()=>{
            store.saveCountry(p.country||'it');
            dialog.close();
            if(current?.provinceCode!==p.provinceCode)loadProvince(p);
        };
        return b;
    };
    const update=()=>{
        updatePlaceholder();
        const query=normalizeGuess(field.value);
        let pool=provinces.filter(p=>(p.country||'it')===activeCountry);
        if(kindFilter&&!query) pool=pool.filter(p=>p.kind===kindFilter);
        const shown=query?pool.filter(p=>p._search.includes(query)):pool.slice();
        if(query) {
            const rank=p=>p._sigla===query?0:p._label.startsWith(query)?1:2;
            shown.sort((a,b)=>rank(a)-rank(b));
        }
        const nodes=[];
        const topMap=!query&&!kindFilter?shown.find(p=>p.kind==='states'||p.kind==='regions'):null;
        if(topMap) {
            nodes.push(makeItem(topMap,true));
            const sub=document.createElement('div');
            sub.className='list-label';
            sub.textContent=activeCountry==='us'
                ? t('Counties by state (50)','Contee per stato (50)')
                : activeCountry==='de'
                ? t('Districts / Kreise by state (13)','Distretti / Kreise per Land (13)')
                : t('Provinces · Municipalities (110)','Province · Comuni (110)');
            nodes.push(sub);
        }
        for(const p of shown) {
            if(topMap&&p.provinceCode===topMap.provinceCode) continue;
            nodes.push(makeItem(p,p.kind==='states'||p.kind==='regions'));
        }
        list.replaceChildren(...nodes);
        if(!shown.length)list.textContent=t('No matches','Nessun risultato');
    };
    field.oninput=update;
    field.onkeydown=e=>{
        if(e.key==='Enter'||e.key==='ArrowDown'){
            e.preventDefault();
            const firstBtn=list.querySelector('button');
            if(e.key==='Enter') firstBtn?.click();
            else firstBtn?.focus();
        }
    };
    syncTabs();
    content.append(tabs,field,list);update();field.focus();
}
function help() {
    const content=modal(t('How to play','Come si gioca'));
    content.innerHTML=t(
        '<p>Choose a country &amp; map at the top — Italy’s 110 provinces, US states &amp; counties, or Germany’s states &amp; districts. Type a name and press Enter. Each find turns gold. Find them all to set a record.</p><p><b>Chips × Mult = Score</b>Smaller regions by area pay more. Find a neighbor of your last find for +70 chips, or touch any other find for +30. Answer within 8 seconds for +0.35× per step. A miss breaks the streak. Mult caps at ×5.</p><p><b>Paid Hints</b>Tap any unfound area to spend points for progressive clues: 1) Initials, 2) Ending, 3) Geographic dossier, 4) More letters. Costs scale with tile value and total hints used, and buying a hint resets your active streak.</p><p><b>Your hand</b>All three cards apply automatically. Bonuses without × add chips. Start with one draw and earn another every five finds. Swap one card or discard the draw. Your hand and map save per region.</p><p><b>Map controls</b>Drag to rotate and tilt. Scroll or pinch to zoom. Drag when zoomed in to pan. Tap a region for its area and chips. The compass shows north.</p>',
        '<p>Scegli paese e mappa in alto — le 110 province italiane, gli stati e le contee USA, oppure i Länder e i distretti tedeschi. Scrivi un nome e premi Invio. Le aree trovate diventano dorate. Trovale tutte per stabilire un record.</p><p><b>Fiches × Moltiplicatore = Punti</b>Le aree meno estese valgono di più. Se confina con l’ultima trovata ottieni 70 fiches extra, con altre già trovate 30. Entro 8 secondi guadagni +0,35× per passo. Un errore interrompe la serie. Il limite è ×5.</p><p><b>Indizi a Punti</b>Tocca un’area non trovata per spendere punti e sbloccare indizi progressivi: 1) Iniziali, 2) Finale, 3) Indizi geografici, 4) Più lettere. Il costo cresce con il valore dell’area e gli indizi usati, e azzera la serie attiva.</p><p><b>La tua mano</b>Le tre carte sono sempre attive. I bonus senza × aggiungono fiches. Una pesca subito e una ogni cinque scoperte. Sostituisci una carta o scarta la nuova. I progressi si salvano per ogni mappa.</p><p><b>Comandi</b>Trascina per ruotare e inclinare. Scorri o pizzica per lo zoom. Trascina con lo zoom attivo per spostarti. Tocca un’area per superficie e fiches. La bussola indica il nord.</p>')+
        '<a href="/playground/">← '+t('Beyond research','Oltre la ricerca')+'</a><details><summary>'+t('Credits','Crediti')+'</summary>Three.js · ISTAT · U.S. Census Bureau (us-atlas) · Eurostat GISCO (NUTS 2024) · <a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a> · Europe terrain data produced using Copernicus data and information funded by the European Union – EU-DEM layers. Global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey. Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration. <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Attribution</a>. '+t('Terrain height is exaggerated.','Le altezze sono amplificate.')+'</details>';
}
function flash(el) {
    animate(el,[{transform:'scale(1)'},{transform:'scale(1.11) rotate(-2deg)',filter:'brightness(1.7)'},{transform:'none'}],540);
}
function burst(event,code) {
    const p=board&&mapReady&&board.scale?board.position(code):{x:$board.clientWidth/2,y:$board.clientHeight/2};
    const w=board&&mapReady&&board.w?board.w:$board.clientWidth;
    $burst.style.left=Math.max(70,Math.min(w-70,p.x))+'px';
    $burst.style.top=Math.max(120,p.y)+'px';
    $burst.textContent='+'+fmt(event.points);
    $burst.hidden=false;
    for(const a of $burst.getAnimations())a.cancel();
    clearTimeout(burst.timer);
    animate($burst,[{opacity:0,transform:'translate(-50%,-90%) scale(.6)'},{opacity:1,offset:.18,transform:'translate(-50%,-170%) scale(1.2)'},{opacity:1,offset:.76,transform:'translate(-50%,-180%)'},{opacity:0,transform:'translate(-50%,-200%)'}],1200);
    if(reduced.matches) $burst.hidden=true;
    burst.timer=setTimeout(()=>$burst.hidden=true,1190);
    flash($score);
    for(const id of event.triggered) flash($hand.querySelector('[data-card="'+id+'"]'));
}
function submit(value) {
    if(!state||busy||state.completedAt)return;
    const normalized=normalizeGuess(value);
    if(!normalized)return;
    const code=answers.get(normalized);
    if(!code) {
        registerMiss(state);save();stats();input.select();
        feedback(kindCopy().miss[lang]+current.label+t('. Try again!','. Riprova!'),'error');
        animate($('controls'),[{transform:'translateX(-6px)'},{transform:'translateX(6px)'},{transform:'none'}]);
        play(196,147);
        return;
    }
    input.value='';
    const entry=entries.get(code);
    if(found.has(code)){
        feedback(entry.officialName+t(' already found',' già trovato'));
        if(board&&mapReady) board.focus(code,true);
        return;
    }
    const timestamp=Date.now();
    const event=scoreGuess({state,entry,lastEntry:entries.get(state.lastFoundCode),timestamp});
    state.replay?.events.push([code,timestamp-(state.startedAt??timestamp),state.lastGuessWasMiss]);
    registerCorrectGuess(state,{code,...event,timestamp});
    completeIfNeeded(state,entries.size);
    found.add(code);
    if(selectedCode===code) selectedCode=null;
    if(board&&mapReady){board.markFound(code);board.focus(code,true)}
    if(state.completedAt) {
        const elapsedMs=getElapsedMs(state);
        if(!bestTime||elapsedMs<bestTime.elapsedMs) {
            bestTime={elapsedMs,completedAt:state.completedAt};store.saveBestTime(current.provinceCode,bestTime);
        }
        if(!bestScore||state.score>bestScore.score){
            bestScore={score:state.score,completedAt:state.completedAt};store.saveBestScore(current.provinceCode,bestScore);
        }
    }
    save();stats();caption();renderHintBox();burst(event,code);
    feedback(entry.officialName+' · '+event.chips+' × '+event.multiplier.toFixed(2)+' = +'+fmt(event.points),'good');
    play(523,659,784,...event.triggered.map((_,i)=>988+i*120));
    if(state.foundCodes.length%interval===0) flash($deck);
    if(state.completedAt) {play(392,523,659,784,1046);records()}
}

async function fetchFile(url,bytes=false,signal,priority) {
    const opts={};
    if(signal) opts.signal=signal;
    if(priority) opts.priority=priority;
    const response=await fetch(url,opts);
    if(!response.ok) throw Error(url);
    return bytes?new Uint8Array(await response.arrayBuffer()):response.json();
}
function buildMeta(meta,aliases) {
    const map=new Map(meta.municipalities.map(e=>[e.istatCode,e]));
    const ans=new Map(Object.entries(aliases));
    for(const entry of map.values()){
        for(const alias of entry.aliases)ans.set(normalizeGuess(alias),entry.istatCode);
    }
    // A complete official name always beats a shorter alias.
    for(const entry of map.values()){
        ans.set(normalizeGuess(entry.officialName),entry.istatCode);
    }
    return {entries:map,answers:ans};
}

let ticket=0,controller=null;
async function loadProvince(province) {
    const turn=++ticket;
    controller?.abort();
    controller=new AbortController();
    const {signal}=controller;
    const {assets,provinceCode:code}=province;
    const cachedMeta=metaCache.get(code);
    const cachedMap=mapCache.get(code);

    busy=!cachedMeta;
    mapReady=false;
    if(!cachedMap||!board) {
        $board.classList.add('loading');
        $loading.textContent=t('Building terrain…','Creo la mappa…');
        $loading.hidden=false;
    }
    if(busy) input.disabled=$submit.disabled=$ranking.disabled=$deck.disabled=true;

    // Prioritize tiny gameplay metadata on cold loads so input & cards go live before the 3D chunk/geometry saturate slow links.
    const metaPromise=cachedMeta
        ? Promise.resolve(cachedMeta)
        : Promise.all([
            fetchFile(assets.metadata,false,signal,'high'),
            fetchFile(assets.aliases,false,signal,'high')
        ]).then(([meta,aliases])=>{
            const parsed=buildMeta(meta,aliases);
            cacheSet(metaCache,code,parsed);
            return parsed;
        });

    let boardLoad,mapPromise;
    const startMap=()=>{
        boardLoad??=getBoard();
        mapPromise??=cachedMap
            ? Promise.resolve(cachedMap)
            : Promise.all([
                fetchFile(assets.municipalities,false,signal),
                fetchFile(assets.outline,false,signal),
                fetchFile('./data/relief/'+code+'.bin',true,signal)
            ]).then(([regions,outline,relief])=>{
                const parsed={regions,outline,relief};
                cacheSet(mapCache,code,parsed);
                return parsed;
            });
    };
    if(cachedMeta) startMap();

    try {
        const parsedMeta=await metaPromise;
        if(turn!==ticket||signal.aborted)return;
        startMap();
        current=province;
        entries=parsedMeta.entries;
        answers=parsedMeta.answers;
        const raw=store.loadSession(code);
        state=restoreState(raw,entries.keys());
        restoreDeck(state,raw);
        beginReplay(state,raw);
        found=new Set(state.foundCodes);
        selectedCode=null;
        bestTime=store.loadBestTime(code);bestScore=store.loadBestScore(code);
        store.saveLastProvince(code);
        store.saveLastProvinceInfo(province);
        busy=false;input.value='';
        save();render();
    } catch(error) {
        if(error?.name==='AbortError'||turn!==ticket)return;
        busy=false;
        $board.classList.remove('loading');
        $loading.hidden=Boolean(state);
        $loading.textContent=t('Could not load map','Mappa non disponibile');
        feedback(t('Choose another province or retry','Riprova o cambia provincia'),'error');
        if(state)stats();
        console.error(error);
        return;
    }

    try {
        const [loadedBoard,parsedMap]=await Promise.all([boardLoad,mapPromise]);
        if(turn!==ticket||signal.aborted)return;
        board=loadedBoard;
        board.load(parsedMap.regions,parsedMap.outline,parsedMap.relief,entries,state.foundCodes);
        mapReady=true;
        $board.classList.remove('loading');
        $loading.hidden=true;
        caption();
        animate(board.canvas,[{opacity:0,transform:'translateY(12px) scale(.96)'},{opacity:1,transform:'none'}],420);
    } catch(error) {
        if(error?.name==='AbortError'||turn!==ticket)return;
        $board.classList.remove('loading');
        $loading.hidden=false;
        $loading.textContent=t('Could not load map','Mappa non disponibile');
        feedback(t('Choose another province or retry','Riprova o cambia provincia'),'error');
        console.error(error);
    }
}

$('plus').onclick=()=>{if(board&&mapReady)board.magnify(1.35)};
$('minus').onclick=()=>{if(board&&mapReady)board.magnify(1/1.35)};
$('center').onclick=()=>{if(board&&mapReady){board.reset();board.focus(null);selectedCode=null;renderHintBox();caption()}};
async function ranking(opts) {
    if(!state||busy||!provinces) return;
    const options=(opts&&typeof opts==='object'&&!('target' in opts))?opts:{};
    try {
        scoresModule??=await import('./js/leaderboard.js');
        if(state&&!busy) scoresModule.showScores({current,state,provinces,t,fmt,modal,button,...options});
    } catch(error) {
        console.error(error);
    }
}
$ranking.onclick=ranking;
$log.onclick=()=>{if(state&&!busy)records()};
$('help').onclick=help;
$('province').onclick=()=>provincesMenu();
$('restart').onclick=restart;
$deck.onclick=showDeck;
const closeModal=()=>{
    if(!store.loadCountry()) store.saveCountry(current?.country||'it');
    dialog.close();
};
$('close').onclick=closeModal;
dialog.addEventListener('cancel',()=>{if(!store.loadCountry()) store.saveCountry(current?.country||'it')});
dialog.onclick=e=>{
    const r=dialog.getBoundingClientRect();
    if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))closeModal();
};
$('language').onclick=()=>{lang=1-lang;store.saveLanguage(t('en','it'));copy()};
$('audio').onclick=()=>{
    sound=!sound;icon('audio',sound?'audio':'silent');
    $('audio').setAttribute('aria-pressed',String(sound));play(523,784);
};
$('theme').onclick=()=>{
    const alt=document.body.classList.toggle('alt');
    try{localStorage.setItem('comune:table',alt?'alt':'default')}catch{}
};
try {document.body.classList.toggle('alt',localStorage.getItem('comune:table')==='alt')}catch{}
document.querySelector('form').onsubmit=e=>{e.preventDefault();submit(input.value);if(!input.disabled)input.focus()};
document.addEventListener('keydown',e=>{
    if(dialog.open||busy||input.disabled||e.ctrlKey||e.metaKey||e.altKey||e.target===input)return;
    if(e.key.length===1&&/\p{L}/u.test(e.key))input.focus();
});
copy();

// Start loading the manifest and the initial province in parallel to avoid a serial waterfall.
const lastCode=store.loadLastProvince('001');
const earlyProvince=lastCode==='001'?DEFAULT_PROVINCE:store.loadLastProvinceInfo(lastCode);
if(earlyProvince) loadProvince(earlyProvince);

const manifestPromise=fetchFile('./data/provinces-manifest.json').then(manifest=>{
    provinces=manifest.provinces;
    for(const p of provinces) {
        p.country=p.country||'it';
        p.kind=p.kind||'municipalities';
        p._label=normalizeGuess(p.label);
        p._sigla=p.sigla.toLowerCase();
        p._search=normalizeGuess(p.label+' '+p.sigla+' '+p.slug+' '+(DE_SEARCH_EXTRAS[p.provinceCode]||''));
    }
    const target=provinces.find(p=>p.provinceCode===lastCode)||provinces.find(p=>p.provinceCode===manifest.defaultProvinceCode)||provinces[0];
    if(state&&!busy) $ranking.disabled=false;
    if(current?.provinceCode===target.provinceCode) {
        current=target;
    } else if(!earlyProvince) {
        loadProvince(target);
    }
    return provinces;
}).catch(()=>{
    if(!current) $loading.textContent=t('Reload to try again','Ricarica per riprovare');
    return null;
});

// Show country selector at startup when the player hasn't chosen a country yet.
if(!store.loadCountry()) countryMenu();
