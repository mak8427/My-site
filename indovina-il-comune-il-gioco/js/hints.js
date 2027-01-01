// Quantitative progressive hint system for Indovina il comune.
// Shared between client UI and server replay verifier (zero dependencies).
//
// Quantitative anti-OP design:
//   Base tile value B = entry.baseChips (typically 140..235, median ~190).
//   Marginal tier cost = round(B * TIER_MULT[tier] * min(2.5, 1 + 0.15 * hintsUsedThisRun))
//     Tier 1 (Initials + length):  0.45 * B  (cum. 0.45 * B)  -> ~85 pts
//     Tier 2 (Ending + frame):     0.65 * B  (cum. 1.10 * B)  -> ~124 pts (cum. > 1.0 * B)
//     Tier 3 (Territory dossier):  0.85 * B  (cum. 1.95 * B)  -> ~162 pts (strictly -EV)
//     Tier 4 (Deep letter reveal): 1.15 * B  (cum. 3.10 * B)  -> ~219 pts (lifeline only)
//   Additionally, buying any hint resets the active combo streak to 0 (x1.00)
//   without setting lastGuessWasMiss (so Recovery Line cannot be cheesed).

export const MAX_HINT_LEVEL = 4;
export const TIER_MULTIPLIERS = Object.freeze([0, 0.45, 0.65, 0.85, 1.15]);
export const ESCALATION_STEP = 0.15;
export const MAX_ESCALATION = 2.5;

const LETTER_RE = /\p{L}/u;
const VOWEL_RE = /[aeiouàèéìòùáíóúäöüy]/iu;

export function getHintEscalation(hintsUsed = 0) {
    const n = Math.max(0, Math.floor(Number(hintsUsed) || 0));
    return Math.min(MAX_ESCALATION, 1 + n * ESCALATION_STEP);
}

export function getHintCost(entry, nextLevel, hintsUsed = 0) {
    if (!entry || !Number.isInteger(nextLevel) || nextLevel < 1 || nextLevel > MAX_HINT_LEVEL) {
        return Infinity;
    }
    const base = Math.max(100, Number(entry.baseChips) || 180);
    return Math.max(25, Math.round(base * TIER_MULTIPLIERS[nextLevel] * getHintEscalation(hintsUsed)));
}

function maskWord(word, level) {
    const chars = Array.from(word);
    const letterIdx = [];
    for (let i = 0; i < chars.length; i++) {
        if (LETTER_RE.test(chars[i])) letterIdx.push(i);
    }
    const len = letterIdx.length;
    if (len === 0) return word;

    const shown = new Set();
    // Tier 1: first letter of every word (2+ letters, or single-letter word left hidden if only 1 word? Show 1st letter for words >= 2)
    if (level >= 1 && len >= 2) {
        shown.add(letterIdx[0]);
    }
    // Tier 2+: also show ending letter if word has at least 3 letters (never reveals 100% of a 2-letter word)
    if (level >= 2 && len >= 3) {
        shown.add(letterIdx[len - 1]);
    }
    // Tier 4: reveal ~55% of interior letters deterministically while always keeping >= 1 interior letter hidden
    if (level >= 4 && len >= 4) {
        const interior = letterIdx.slice(1, -1);
        const maxExtra = Math.max(1, Math.min(interior.length - 1, Math.ceil(interior.length * 0.55)));
        let added = 0;
        for (let k = 0; k < interior.length && added < maxExtra; k += 2) {
            shown.add(interior[k]);
            added++;
        }
    }

    return chars.map((ch, i) => {
        if (!LETTER_RE.test(ch)) return ch;
        return shown.has(i) ? ch : '_';
    }).join(' ');
}

export function buildNameMask(officialName, level) {
    if (!officialName || level <= 0) return '???';
    // Split on spaces and hyphens/apostrophes while keeping separators intact
    const parts = officialName.split(/(\s+|-|'|’)/);
    return parts.map(part => {
        if (!part) return '';
        if (/^\s+$/.test(part)) return '   ';
        if (/^(-|'|’)$/.test(part)) return part;
        return maskWord(part, level);
    }).join('');
}

function haversineKm(a, b) {
    const R = 6371;
    const toRad = d => d * Math.PI / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const lat1 = toRad(a.lat);
    const lat2 = toRad(b.lat);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function compassDir(from, to, lang) {
    const dLat = to.lat - from.lat;
    const dLng = (to.lng - from.lng) * Math.cos(((from.lat + to.lat) / 2) * Math.PI / 180);
    const deg = ((Math.atan2(dLng, dLat) * 180 / Math.PI) + 360) % 360;
    const dirsEn = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const dirsIt = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
    const idx = Math.round(deg / 45) % 8;
    return (lang === 1 ? dirsIt : dirsEn)[idx];
}

export function buildTerritoryDossier(entry, entries, foundSet, lang = 0) {
    const it = lang === 1;
    const facts = [];

    // 1. Border vs Interior + neighbor count
    const nList = entry.neighbors || [];
    const pos = entry.isBorderMunicipality
        ? (it ? 'Sul confine' : 'On border')
        : (it ? 'Interno' : 'Interior');
    facts.push(`${pos} · ${nList.length} ${it ? 'confinanti' : (nList.length === 1 ? 'neighbor' : 'neighbors')}`);

    // 2. Size rank
    if (entry.sizeDecile === 1) {
        facts.push(it ? 'Tra il 10% più piccoli' : 'Smallest 10% by area');
    } else if (entry.sizeDecile === 10) {
        facts.push(it ? 'Tra il 10% più estesi' : 'Largest 10% by area');
    } else if (entry.sizeQuartile === 1) {
        facts.push(it ? '25% più piccoli' : 'Smallest 25%');
    } else if (entry.sizeQuartile === 4) {
        facts.push(it ? '25% più estesi' : 'Largest 25%');
    }

    // 3. Vowel & word count
    const letters = Array.from(entry.officialName).filter(ch => LETTER_RE.test(ch));
    const vowels = letters.filter(ch => VOWEL_RE.test(ch)).length;
    const words = entry.officialName.trim().split(/[\s-]+/).filter(Boolean).length;
    facts.push(`${letters.length} ${it ? 'lettere' : 'letters'} (${vowels} ${it ? 'vocali' : 'vowels'})${words > 1 ? ` · ${words} ${it ? 'parole' : 'words'}` : ''}`);

    // 4. Geographic relation: directly touching found neighbors OR nearest found territory bearing+km
    if (entries && foundSet && foundSet.size > 0) {
        const touchingNames = [];
        for (const nCode of nList) {
            if (foundSet.has(nCode)) {
                const nEntry = entries.get(nCode);
                if (nEntry) touchingNames.push(nEntry.officialName);
            }
        }
        if (touchingNames.length > 0) {
            const shown = touchingNames.slice(0, 2).join(', ');
            facts.push((it ? 'Confina con ' : 'Borders ') + shown);
        } else if (entry.focusPoint) {
            let best = null;
            let bestKm = Infinity;
            for (const fCode of foundSet) {
                const fEntry = entries.get(fCode);
                if (!fEntry?.focusPoint) continue;
                const d = haversineKm(fEntry.focusPoint, entry.focusPoint);
                if (d < bestKm) {
                    bestKm = d;
                    best = fEntry;
                }
            }
            if (best) {
                const dir = compassDir(best.focusPoint, entry.focusPoint, lang);
                const km = bestKm < 10 ? bestKm.toFixed(1) : Math.round(bestKm);
                facts.push(it
                    ? `${km} km a ${dir} di ${best.officialName}`
                    : `${km} km ${dir} of ${best.officialName}`);
            }
        }
    }

    return facts;
}

export function hintTierLabel(level, lang = 0) {
    const it = lang === 1;
    switch (level) {
        case 1: return it ? 'Iniziali' : 'Initials';
        case 2: return it ? 'Finale' : 'Ending';
        case 3: return it ? 'Indizi geo' : 'Geo clues';
        case 4: return it ? 'Più lettere' : 'More letters';
        default: return '';
    }
}
