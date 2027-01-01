// Shared nickname moderation filter for client & server (zero dependencies).
// Blocks racial/homophobic/ableist slurs, hate speech, blasphemy, and profanity
// including leetspeak, homoglyph, separator, and repeated-character evasions.

const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} _.-]{0,15}$/u;

const HOMOGLYPHS = {
    'а': 'a', 'à': 'a', 'á': 'a', 'â': 'a', 'ã': 'a', 'ä': 'a', 'å': 'a', 'α': 'a', '@': 'a', '4': 'a',
    'в': 'b', '8': 'b',
    'с': 'c', 'ç': 'c',
    'е': 'e', 'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e', 'є': 'e', '3': 'e',
    '6': 'g', '9': 'g',
    'н': 'h',
    'і': 'i', 'ì': 'i', 'í': 'i', 'î': 'i', 'ï': 'i', '1': 'i', '!': 'i', '|': 'i',
    'к': 'k',
    'м': 'm',
    'п': 'n', 'ñ': 'n',
    'о': 'o', 'ò': 'o', 'ó': 'o', 'ô': 'o', 'õ': 'o', 'ö': 'o', 'ø': 'o', '0': 'o',
    'р': 'p',
    'г': 'r',
    'ѕ': 's', '5': 's', '$': 's', 'ß': 'ss',
    'т': 't', '7': 't',
    'у': 'y', 'ù': 'u', 'ú': 'u', 'û': 'u', 'ü': 'u',
    'х': 'x',
    '2': 'z',
};

// Substring match against separator-stripped and repeated-letter-collapsed forms.
// Chosen to catch evasion (e.g. "n.e.g.r.o", "n3gr0", "nnnegrooo") without
// false-positiving on ordinary names (e.g. Massimo, Cassino, Negrar, Cuneo).
const SUBSTRING_BLOCKED = [
    // Racial & ethnic slurs (IT / EN / DE)
    'negro', 'negri', 'negre', 'negracc', 'negron', 'negroid',
    'nigger', 'nigga', 'nigg', 'niga', 'nigr', 'niglet', 'niqqa',
    'kike', 'chink', 'gook', 'wetback', 'beaner', 'raghead', 'towelhead',
    'darkie', 'sambo',
    'terrone', 'terroni', 'zingaro', 'zingari', 'marocchin',
    // Homophobic / transphobic / ableist slurs
    'faggot', 'fagot', 'frocio', 'froci', 'finocchio', 'finocchi', 'ricchione', 'ricchioni',
    'tranny', 'shemale', 'retard', 'ritardat', 'mongoloide', 'handicappat',
    // Hate speech / Nazi / fascist
    'hitler', 'adolf', 'nazist', 'nazi', 'swastika', 'svastica', 'siegheil',
    'mussolini', 'fascist', 'holocaust', 'olocaust', '1488',
    // Strong profanity & sexual abuse (IT / EN / DE)
    'fuck', 'fuk', 'fck', 'motherf', 'shit', 'bitch', 'whore', 'cunt', 'slut',
    'rape', 'rapist', 'stupro', 'stuprat', 'pedofil', 'pedophil',
    'cazzo', 'cazzi', 'cazzat', 'vaffanculo', 'fanculo', 'incul',
    'stronzo', 'stronza', 'stronzi', 'merda', 'merde', 'merdos',
    'puttana', 'puttane', 'puttani', 'troia', 'troie', 'zoccola', 'zoccole',
    'coglione', 'coglioni', 'minchia', 'minchie', 'sborra', 'sborro', 'pompin',
    'porcodio', 'porcamadonna', 'diocane', 'dioporco', 'diomerda', 'dioboia',
    'diobestia', 'dioladro', 'dioinfame', 'madonnaputtana', 'madonnatroia',
    'madonnacane', 'cristodio', 'porcocristo', 'porcomadonna',
    'scheiss', 'arschloch', 'hurensohn', 'fotze', 'wichser', 'missgeburt',
];

// Whole-token match only (avoids Scunthorpe false positives like "Cassino", "Massimo", "Sesto").
const TOKEN_BLOCKED = new Set([
    'fag', 'fags', 'kkk', 'ass', 'asses', 'asshole', 'cum', 'jizz',
    'dick', 'dicks', 'cock', 'cocks', 'pussy', 'twat', 'wank', 'wanker',
    'porn', 'porno', 'boob', 'boobs', 'tits', 'milf', 'anal', 'suck',
    'culo', 'culi', 'fica', 'figa', 'fighe', 'sesso', 'cagna', 'puta', 'puto',
    'boia', 'duce', 'neg', 'negra', 'nigg', 'nig', 'coon', 'spic', 'paki', 'wog',
    'heil', 'fck', 'stfu', 'gtfo', 'kys',
]);

function fold(raw) {
    const decomposed = raw.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    let out = '';
    for (const ch of decomposed) {
        out += HOMOGLYPHS[ch] ?? ch;
    }
    return out;
}

function collapseRepeats(str) {
    return str.replace(/(.)\1+/g, '$1');
}

export function isValidNameFormat(name) {
    return typeof name === 'string' && NAME_RE.test(name);
}

export function isProfaneName(raw) {
    if (typeof raw !== 'string') return false;
    const trimmed = raw.normalize('NFC').trim();
    if (!trimmed) return false;

    // Also check raw digits before folding (e.g. "1488")
    const rawCompact = trimmed.toLowerCase().replace(/[\s._-]+/g, '');
    if (rawCompact.includes('1488') || rawCompact.includes('88ss') || rawCompact.includes('ss88')) {
        return true;
    }

    const folded = fold(trimmed);
    const tokens = folded.split(/[\s._-]+/).filter(Boolean);
    for (const tok of tokens) {
        if (TOKEN_BLOCKED.has(tok) || TOKEN_BLOCKED.has(collapseRepeats(tok))) {
            return true;
        }
    }

    const compact = folded.replace(/[^a-z0-9]/g, '');
    const collapsed = collapseRepeats(compact);

    // Secondary variant where '1' maps to 'l' (catches "h1tler", "s1ut", "cu1o")
    const rawLower = trimmed.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const compactL = fold(rawLower.replace(/1/g, 'l')).replace(/[^a-z0-9]/g, '');
    const collapsedL = collapseRepeats(compactL);

    const candidates = [compact, collapsed, compactL, collapsedL];
    for (const cand of candidates) {
        if (/negra(?!r)/.test(cand)) return true;
    }
    for (const term of SUBSTRING_BLOCKED) {
        const termCollapsed = collapseRepeats(term);
        for (const cand of candidates) {
            if (cand.includes(term) || (termCollapsed.length >= 4 && cand.includes(termCollapsed))) {
                return true;
            }
        }
    }
    return false;
}

export const ANIMAL_NAMES = [
    'Volpe', 'Gufo', 'Riccio', 'Lupo', 'Tasso', 'Gatto',
    'Cervo', 'Orso', 'Falco', 'Lontra', 'Panda', 'Tigre',
    'Aquila', 'Cigno', 'Delfino', 'Corvo', 'Lince', 'Capra',
    'Puma', 'Rana', 'Foca', 'Alce', 'Geco', 'Toro',
];

export function generateAnimalNickname(seed) {
    let hash;
    if (typeof seed === 'string' && seed.length > 0) {
        hash = 2166136261;
        for (let i = 0; i < seed.length; i++) {
            hash ^= seed.charCodeAt(i);
            hash = Math.imul(hash, 16777619) >>> 0;
        }
    } else {
        hash = Math.floor(Math.random() * 0xffffffff) >>> 0;
    }
    const animal = ANIMAL_NAMES[hash % ANIMAL_NAMES.length];
    const num = 10 + ((hash >>> 8) % 90); // 10..99
    return `${animal}${num}`;
}

export function validateNickname(raw) {
    const name = typeof raw === 'string' ? raw.normalize('NFC').trim() : '';
    if (!isValidNameFormat(name)) return {ok: false, reason: 'format', name};
    if (isProfaneName(name)) return {ok: false, reason: 'inappropriate', name};
    return {ok: true, reason: null, name};
}

export function sanitizeNickname(raw, seed) {
    const name = typeof raw === 'string' ? raw.normalize('NFC').trim() : '';
    if (!isValidNameFormat(name)) return {ok: false, reason: 'format', name, replaced: false};
    if (isProfaneName(name)) {
        return {ok: true, reason: null, name: generateAnimalNickname(seed), replaced: true};
    }
    return {ok: true, reason: null, name, replaced: false};
}
