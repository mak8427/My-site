import {createEmptyState, registerCorrectGuess, registerMiss, registerHint} from './game-state.js';
import {scoreGuess, MODIFIER_POOL} from './scoring.js';
import {draw, resolve, draws, interval} from './deck.js';
import {getHintCost, MAX_HINT_LEVEL} from './hints.js';

// Only record accepted towns, relative times, streak breaks and resolved draws.
// No typed guesses, names or wall-clock timestamps are needed for verification.
export function beginReplay(state, saved) {
    if (saved?.replay?.events && Array.isArray(saved.replay.events)) {
        state.replay = saved.replay;
    } else if (!state.foundCodes.length && !state.score) {
        state.replay = {hand: [...state.activeModifiers], events: []};
    }
}

export function replayRun(entries, replay) {
    const {hand, events} = replay;
    const pool = MODIFIER_POOL.map(card => card.id);
    if (!Array.isArray(hand) || hand.length !== 3 || new Set(hand).size !== 3 ||
        !hand.every(id => pool.includes(id)) || !Array.isArray(events) ||
        events.length > entries.size * (MAX_HINT_LEVEL + 1) + 1 + Math.floor(entries.size / interval)) throw Error('Invalid run');

    const state = createEmptyState();
    state.activeModifiers = [...hand];
    state.deck = {stock: pool.filter(id => !hand.includes(id)), spent: [], used: 0};
    let previous = 0;
    for (const action of events) {
        if (!Array.isArray(action) || state.foundCodes.length === entries.size) throw Error('Invalid event');
        if (action.length === 2 && action[0] === 'H') {
            const code = action[1];
            const entry = entries.get(code);
            if (!entry || state.foundCodes.includes(code)) throw Error('Invalid hint');
            const nextLevel = (state.hints[code] || 0) + 1;
            if (nextLevel > MAX_HINT_LEVEL) throw Error('Hint limit exceeded');
            const cost = getHintCost(entry, nextLevel, state.hintsUsed);
            if (state.score < cost) throw Error('Insufficient score for hint');
            registerHint(state, {code, level: nextLevel, cost});
            continue;
        }
        if (action.length === 2) {
            const [slot, card] = action;
            if (![-1, 0, 1, 2].includes(slot) || !draws(state)) throw Error('Invalid draw');
            // Any order of the remaining cards is possible in a shuffled deck.
            const deck = state.deck;
            if (!deck.stock.length) deck.stock = deck.spent.splice(0);
            const index = deck.stock.indexOf(card);
            if (index < 0) throw Error('Card unavailable');
            deck.stock.push(...deck.stock.splice(index, 1));
            draw(state);
            resolve(state, slot);
            continue;
        }
        const [code, elapsed, missed] = action;
        const entry = entries.get(code);
        if (action.length !== 3 || !entry || state.foundCodes.includes(code) ||
            !Number.isSafeInteger(elapsed) || elapsed < previous || (!state.foundCodes.length && elapsed !== 0) ||
            typeof missed !== 'boolean') throw Error('Invalid guess');
        if (missed) registerMiss(state);
        const timestamp = elapsed + 1;
        const result = scoreGuess({state, entry, lastEntry: entries.get(state.lastFoundCode), timestamp});
        registerCorrectGuess(state, {code, timestamp, ...result});
        previous = elapsed;
    }
    if (!state.foundCodes.length) throw Error('Empty run');
    return {score: state.score, found: state.foundCodes.length};
}
