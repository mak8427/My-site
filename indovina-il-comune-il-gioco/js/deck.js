import { MODIFIER_POOL, pickRunModifiers } from './scoring.js';

const ids = MODIFIER_POOL.map(card => card.id);
export const interval = 5;

function shuffle(stack) {
    for(let i=stack.length-1;i>0;i--) {
        const j=Math.floor(Math.random()*(i+1));
        [stack[i],stack[j]]=[stack[j],stack[i]];
    }
    return stack;
}

// An outstanding draw is saved, so reopening the game cannot reroll a card.
export function restoreDeck(state, raw) {
    const active=[...new Set(state.activeModifiers.filter(id=>ids.includes(id)))];
    if(active.length!==3) {
        const deck=pickRunModifiers(Math.random,ids.length);
        state.activeModifiers=deck.splice(0,3);
        state.deck={stock:deck,spent:[],pending:null,used:0};
        return;
    }
    const d=raw?.deck;
    if(Array.isArray(d?.stock)&&Array.isArray(d.spent)&&Number.isInteger(d.used)&&d.used>=0&&d.used<=earned(state)) {
        const all=[...active,...d.stock,...d.spent,...(d.pending?[d.pending]:[])];
        if(all.length===ids.length&&ids.every(id=>all.includes(id))) {
            state.deck=d;
            return;
        }
    }
    state.deck={stock:shuffle(ids.filter(id=>!active.includes(id))),spent:[],pending:null,used:0};
}
const earned=state=>1+Math.floor(state.foundCodes.length/interval);
export const draws=state=>earned(state)-state.deck.used;
export function draw(state) {
    const deck=state.deck;
    if(deck.pending||!draws(state)||state.completedAt) return;
    if(!deck.stock.length) deck.stock=shuffle(deck.spent.splice(0));
    deck.pending=deck.stock.pop();
    deck.used++;
}
export function resolve(state,slot) {
    const deck=state.deck;
    if(!deck.pending) return;
    if(slot>=0&&slot<3) deck.spent.push(...state.activeModifiers.splice(slot,1,deck.pending));
    else deck.spent.push(deck.pending);
    deck.pending=null;
}
