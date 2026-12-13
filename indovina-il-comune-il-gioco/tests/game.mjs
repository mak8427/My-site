import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createEmptyState,restoreState} from '../js/game-state.js';
import {MODIFIER_POOL,scoreGuess} from '../js/scoring.js';
import {cards} from '../js/cards.js';
import {restoreDeck,draws,draw,resolve} from '../js/deck.js';
import {normalizeGuess} from '../js/normalize.js';

const ids=MODIFIER_POOL.map(mod=>mod.id).sort();
assert.deepEqual(Object.keys(cards).sort(),ids);
const old={activeModifiers:['long-name','short-fuse','fast-hands'],score:950,foundCodes:['001']};
const game=restoreState(old,['001']);
restoreDeck(game,old);
assert.equal(game.score,950);
assert.equal(draws(game),1);
for(let n=0;n<40;n++) {
    draw(game);
    const card=game.deck.pending;
    assert(card);
    draw(game);
    assert.equal(game.deck.pending,card);
    const copy=JSON.parse(JSON.stringify(game));
    restoreDeck(game,copy);
    assert.equal(game.deck.pending,card);
    resolve(game,n%4-1);
    assert.deepEqual([...game.activeModifiers,...game.deck.stock,...game.deck.spent].sort(),ids);
    assert.equal(draws(game),0);
    for(let i=0;i<5;i++)game.foundCodes.push(String(game.foundCodes.length));
}
const state=createEmptyState();
state.activeModifiers=['small-town-fever','fast-hands','neighbor-chain'];
const entry={sizeQuartile:1,officialName:'Rivoli',normalizedName:'rivoli',baseChips:100,neighbors:['001']};
const event=scoreGuess({state,entry,timestamp:1000});
assert.equal(event.points,220);
assert.deepEqual(event.triggered,['small-town-fever']);
const json=name=>JSON.parse(readFileSync(new URL('../'+name,import.meta.url)));
let count=0;
const provinces=json('data/provinces-manifest.json').provinces;
for(const {assets,provinceCode} of provinces) {
    const {municipalities}=json(assets.metadata);
    const codes=new Set(json(assets.municipalities).features.map(f=>f.properties.istatCode));
    assert.deepEqual(codes,new Set(municipalities.map(m=>m.istatCode)));
    assert.equal(new Set(municipalities.map(m=>normalizeGuess(m.officialName))).size,codes.size);
    assert.equal(readFileSync(new URL('../data/relief/'+provinceCode+'.bin',import.meta.url)).length,160*160);
    count+=codes.size;
}
console.log('Passed deck, scoring and data checks for',provinces.length,'provinces and',count,'municipalities.');
