import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {leaderboard} from '../server/leaderboard.mjs';
import {validateNickname, sanitizeNickname, ANIMAL_NAMES} from '../js/name-filter.js';
import {getHintCost, buildNameMask, buildTerritoryDossier, MAX_HINT_LEVEL} from '../js/hints.js';
import {beginReplay, replayRun} from '../js/ranked-run.js';
import {createEmptyState, registerCorrectGuess, registerMiss, registerHint} from '../js/game-state.js';
import {restoreDeck, draws, draw, resolve} from '../js/deck.js';
import {scoreGuess} from '../js/scoring.js';

function run(file, count) {
    const {municipalities} = JSON.parse(readFileSync(new URL('../data/provinces/' + file + '/municipalities.json', import.meta.url)));
    const entries = new Map(municipalities.map(m => [m.istatCode, m]));
    const state = createEmptyState();
    restoreDeck(state);
    beginReplay(state);
    for (const entry of municipalities.slice(0, count)) {
        const i = state.foundCodes.length;
        if (draws(state)) {
            draw(state);
            const slot = i % 4 - 1;
            state.replay.events.push([slot, state.deck.pending]);
            resolve(state, slot);
        }
        if (i % 7 === 0) registerMiss(state);
        const timestamp = 10000 + i * 2400;
        const code = entry.istatCode;
        state.replay.events.push([code, timestamp - 10000, state.lastGuessWasMiss]);
        const event = scoreGuess({state, entry, lastEntry: entries.get(state.lastFoundCode), timestamp});
        registerCorrectGuess(state, {code, timestamp, ...event});
    }
    assert.deepEqual(replayRun(entries, state.replay), {score: state.score, found: state.foundCodes.length});
    return {score: state.score, replay: state.replay};
}

const dir = mkdtempSync(join(tmpdir(), 'comune-'));
const server = leaderboard(dir).listen(0, '127.0.0.1');
await once(server, 'listening');
const get = (code = '032', options) => fetch('http://127.0.0.1:' + server.address().port + '/scores?province=' + code, options);
const token = 'a'.repeat(32);
const post = (body, code) => get(code, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({token, ...body})});
try {
    // Unit-test nickname profanity / slur filter & animal+number replacement
    const animalRe = new RegExp(`^(${ANIMAL_NAMES.join('|')})\\d{2}$`);
    for (const bad of [
        'negro', 'NEGRO', 'N3gr0', 'n.e.g.r.o', 'n e g r o', 'nnnegrooo', 'n1gg3r',
        'frocio', 'PorcoDio', 'vaffanculo', 'H1tler', 'f.u.c.k', 'culo', 'c_a_z_z_o',
    ]) {
        const res = validateNickname(bad);
        assert.equal(res.ok, false, `Expected "${bad}" to be blocked`);
        assert.equal(res.reason, 'inappropriate', `Expected "${bad}" reason=inappropriate`);
        const san = sanitizeNickname(bad, 'seed-' + bad);
        assert.equal(san.ok, true);
        assert.equal(san.replaced, true);
        assert.match(san.name, animalRe, `Expected animal+number replacement for "${bad}", got "${san.name}"`);
    }
    for (const okName of ['Èlia_7', 'Torino', 'Negrar', 'Massimo', 'Cassino', 'Sesto', 'Cuneo', 'Davide M.']) {
        assert.equal(validateNickname(okName).ok, true, `Expected "${okName}" to be allowed`);
        const san = sanitizeNickname(okName, 'seed-ok');
        assert.equal(san.ok, true);
        assert.equal(san.replaced, false);
        assert.equal(san.name, okName);
    }

    // Unit-test quantitative progressive hints (cost curve, anti-OP invariants, masks, dossier & replay)
    {
        const {municipalities} = JSON.parse(readFileSync(new URL('../data/provinces/032-trieste/municipalities.json', import.meta.url)));
        const entries = new Map(municipalities.map(m => [m.istatCode, m]));
        const sample = municipalities[0];
        const c1 = getHintCost(sample, 1, 0);
        const c2 = getHintCost(sample, 2, 1);
        const c3 = getHintCost(sample, 3, 2);
        const c4 = getHintCost(sample, 4, 3);
        assert.ok(c1 < c2 && c2 < c3 && c3 < c4, 'Hint tiers must strictly escalate in cost');
        // Quantitative anti-OP check: Tier 1+2 cumulative cost exceeds raw baseChips
        assert.ok(c1 + c2 > sample.baseChips, 'Cumulative Tier 1+2 cost must exceed baseChips');
        // Masks never reveal 100% of a word (even 2-letter names)
        assert.equal(buildNameMask('Ro', 1), 'R _');
        assert.equal(buildNameMask('Ro', 2), 'R _');
        assert.equal(buildNameMask('Torino', 1), 'T _ _ _ _ _');
        assert.equal(buildNameMask('Torino', 2), 'T _ _ _ _ o');
        assert.notEqual(buildNameMask('Torino', 4).replace(/\s+/g, ''), 'Torino');
        const dossier = buildTerritoryDossier(sample, entries, new Set([municipalities[1].istatCode]), 0);
        assert.ok(dossier.length >= 3, 'Dossier should provide at least 3 geographic/structural facts');

        // Replay verification with paid hints (including combo reset & exact point deduction)
        const hState = createEmptyState();
        restoreDeck(hState);
        beginReplay(hState);
        const m0 = municipalities[0], m1 = municipalities[1];
        const ev0 = scoreGuess({state: hState, entry: m0, lastEntry: null, timestamp: 1});
        hState.replay.events.push([m0.istatCode, 0, false]);
        registerCorrectGuess(hState, {code: m0.istatCode, timestamp: 1, ...ev0});
        // Buy Tier 1 hint on m1 (must succeed since ev0.points >= cost, and resets activeStreak to 0)
        const hCost = getHintCost(m1, 1, 0);
        assert.ok(hState.score >= hCost);
        hState.replay.events.push(['H', m1.istatCode]);
        registerHint(hState, {code: m1.istatCode, level: 1, cost: hCost});
        assert.equal(hState.activeStreak, 0, 'Buying a hint must reset active streak');
        assert.equal(hState.lastGuessWasMiss, false, 'Buying a hint must not trigger Recovery Line');
        const ev1 = scoreGuess({state: hState, entry: m1, lastEntry: m0, timestamp: 2000});
        hState.replay.events.push([m1.istatCode, 1999, false]);
        registerCorrectGuess(hState, {code: m1.istatCode, timestamp: 2000, ...ev1});
        assert.deepEqual(replayRun(entries, hState.replay), {score: hState.score, found: 2});

        // Tampered hint replay (trying to buy >4 hints on same town) must be rejected
        const badReplay = structuredClone(hState.replay);
        badReplay.events.push(['H', municipalities[2].istatCode], ['H', municipalities[2].istatCode],
            ['H', municipalities[2].istatCode], ['H', municipalities[2].istatCode], ['H', municipalities[2].istatCode]);
        assert.throws(() => replayRun(entries, badReplay), /Insufficient score|Hint limit/);
    }

    const data = {name: 'Èlia_7', ...run('032-trieste', 6)};
    assert.equal((await get('bad')).status, 404);
    assert.equal((await post({...data, name: '<script>'})).status, 400);
    // Offensive names submitted to server are silently replaced with Animal + 2-digit number
    const badToken = 'c'.repeat(32);
    const badPostRes = await post({...run('032-trieste', 1), name: 'N3.gr0', token: badToken});
    assert.equal(badPostRes.status, 200);
    const badPostJson = await badPostRes.json();
    assert.equal(badPostJson.status, 'posted');
    assert.match(badPostJson.name, animalRe);
    assert.equal(badPostJson.rows[0].name, badPostJson.name);
    assert.equal((await post({remove: true, token: badToken})).status, 200);
    assert.equal((await post({...data, score: 10000000})).status, 422);
    for (const event of [data.replay.events[1], [0, data.replay.hand[0]], ['001001', 0, false]]) {
        const copy = structuredClone(data);
        copy.replay.events.splice(2, 0, event);
        assert.equal((await post(copy)).status, 422);
    }
    const short = {name: 'First', ...run('032-trieste', 1)};
    assert.equal((await (await post(short)).json()).rank, 1);
    assert.equal((await (await post(data)).json()).status, 'posted');
    assert.equal((await (await post(short)).json()).status, 'kept');
    assert.deepEqual((await (await get()).json()).rows, [{name: data.name, found: 6, score: data.score}]);
    assert.deepEqual((await (await get('001')).json()).rows, []);
    assert.equal((await (await post({name:'Other', token:'b'.repeat(32), ...run('032-trieste', 1)})).json()).rank, 2);
    assert.equal((await (await post({remove:true})).json()).rows.length, 1);
    assert.equal((await (await post({name: 'Torino', ...run('001-torino', 312)}, '001')).json()).rows[0].found, 312);
    assert.equal((await post({name: 'a'.repeat(30000)})).status, 413);
    for (let i=0;i<6;i++) await post({remove:true});
    assert.equal((await post(data)).status, 429);
    console.log('Replay, province isolation, score validation, rank, removal and limits passed');
} finally {
    server.close();
    rmSync(dir, {recursive:true, force:true});
}
