import {sanitizeNickname} from './name-filter.js';

const key = 'comune:leaderboard';
function player() {
    try { return JSON.parse(localStorage.getItem(key)) || {}; }
    catch { return {}; }
}

function identity() {
    const saved = player();
    if (!saved.token) {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        saved.token = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
        saved.posted = {};
        localStorage.setItem(key, JSON.stringify(saved));
    }
    return saved;
}

function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}

export function showScores({current, state, provinces, t, fmt, modal, button, autoFocus = false, onMissed = null}) {
    const content = modal(t('Leaderboard', 'Classifica'));
    const select = el('select');
    select.setAttribute('aria-label', t('Map', 'Mappa'));
    const groups = [
        ['it', t('Italy · Provinces', 'Italia · Province')],
        ['us', t('United States · States & Counties', 'Stati Uniti · Stati e Contee')],
        ['de', t('Germany · States & Districts', 'Germania · Länder e Distretti')]
    ];
    for (const [country, title] of groups) {
        const list = provinces.filter(p => (p.country || 'it') === country);
        if (!list.length) continue;
        const group = document.createElement('optgroup');
        group.label = title;
        for (const p of list) group.append(new Option(p.label + ' · ' + p.sigla, p.provinceCode));
        select.append(group);
    }
    select.value = current.provinceCode;
    const panel = el('section', undefined, 'rank-panel');
    content.append(select, panel);
    select.onchange = openBoard;
    openBoard();

    function openBoard() {
        const code = select.value;
        const here = code === current.provinceCode;
        const url = './scores?province=' + code;
        const area = el('div', undefined, 'rank-actions');
        const status = el('p', '', 'rank-status');
        status.setAttribute('role', 'status');
        const list = el('div', undefined, 'rank-list');
        panel.replaceChildren(area, status, list);

        function actions() {
            area.replaceChildren();
            const saved = player();
            if (here && state.score > 0 && state.replay) {
                const form = el('form');
                const field = el('input');
                field.required = true;
                field.autocomplete = 'off';
                field.maxLength = 16;
                field.placeholder = t('Nickname', 'Soprannome');
                field.setAttribute('aria-label', field.placeholder);
                field.value = saved.name || '';
                const post = el('button', t('Post ', 'Pubblica ') + fmt(state.score), 'key yellow');
                form.append(field, post);
                form.onsubmit = event => {
                    event.preventDefault();
                    let seed;
                    try { seed = identity().token; } catch {}
                    const check = sanitizeNickname(field.value, seed);
                    if (!check.ok) {
                        status.textContent = t('Start with a letter or number. Use letters, numbers, spaces, . - or _',
                            'Inizia con una lettera o un numero. Usa lettere, numeri, spazi, . - o _');
                        field.focus();
                        return;
                    }
                    if (check.replaced) field.value = check.name;
                    request({name: check.name, score: state.score, replay: state.replay});
                };
                area.append(form, el('p', t('Public nickname, score and towns found. Only your best score on this browser counts.',
                    'Nome, punti e numero di comuni saranno pubblici. Vale il tuo record su questo browser.')));
                if (autoFocus) {
                    autoFocus = false;
                    requestAnimationFrame(() => field.focus());
                }
            } else if (here) {
                area.append(el('p', state.score
                    ? t('Start a new run to post. This save predates the leaderboard.', 'Inizia una nuova partita per pubblicare. Questo salvataggio precede la classifica.')
                    : t('Find a town to post your score.', 'Trova un comune per pubblicare il punteggio.')));
            }
            if (saved.posted?.[code]) {
                const remove = button(t('Remove my score', 'Rimuovi il mio punteggio'), () => {
                    remove.textContent = t('Confirm removal', 'Conferma rimozione');
                    remove.onclick = () => request({remove: true});
                }, 'remove-score');
                area.append(remove);
            }
            if (here && state.surrendered && typeof onMissed === 'function') {
                area.append(button(t('See missed places', 'Vedi luoghi mancati'), () => onMissed(), ''));
            }
        }

        function render(rows, rank) {
            if (!rows.length) {
                list.replaceChildren(el('p', t('No scores yet. Take first place!', 'Nessun punteggio. Conquista il primo posto!'), 'empty'));
                return;
            }
            const table = el('table');
            const head = table.createTHead().insertRow();
            for (const title of ['#', t('Player', 'Giocatore'), t('Found', 'Comuni'), t('Score', 'Punti')]) {
                head.append(el('th', title));
            }
            const body = table.createTBody();
            rows.forEach(({name, score, found}, i) => {
                const row = body.insertRow();
                if (rank === i + 1) row.className = 'my-rank';
                for (const text of [i + 1, name, found, fmt(score)]) row.insertCell().textContent = text;
            });
            list.replaceChildren(table);
            list.scrollTop = 0;
            table.querySelector('.my-rank')?.scrollIntoView({block: 'nearest'});
        }

        async function request(payload) {
            status.textContent = t('Loading…', 'Caricamento…');
            select.disabled = true;
            area.querySelectorAll('button').forEach(b => b.disabled = true);
            try {
                let options = {};
                if (payload) {
                    let saved;
                    try { saved = identity(); }
                    catch {
                        status.textContent = t('Enable browser storage to post.', 'Abilita la memoria del browser per pubblicare.');
                        return;
                    }
                    options = {method: 'POST', headers: {'Content-Type': 'application/json'},
                        body: JSON.stringify({...payload, token: saved.token})};
                }
                const response = await fetch(url, {...options, cache: 'no-store', signal: AbortSignal.timeout(10000)});
                if (response.status === 429) {
                    status.textContent = t('Try again in a minute.', 'Riprova tra un minuto.');
                    return;
                }
                if (response.status === 400) {
                    let errBody = {};
                    try { errBody = await response.json(); } catch {}
                    status.textContent = errBody?.error === 'inappropriate_name'
                        ? t('That nickname is not allowed. Choose another.',
                            'Questo soprannome non è consentito. Scegline un altro.')
                        : t('Invalid nickname.', 'Soprannome non valido.');
                    return;
                }
                if (response.status === 422) {
                    status.textContent = t('Could not verify this run. Start a new run to post.', 'Partita non verificabile. Iniziane una nuova per pubblicare.');
                    return;
                }
                if (!response.ok) throw Error();
                const {rows, rank, status: outcome, name: assignedName} = await response.json();
                if (payload) {
                    const saved = player();
                    if (rank) saved.posted[code] = true;
                    else delete saved.posted[code];
                    if (assignedName || payload.name) saved.name = assignedName || payload.name;
                    try { localStorage.setItem(key, JSON.stringify(saved)); } catch {}
                }
                if (!panel.isConnected) return;
                actions();
                render(rows, rank);
                status.textContent = ({
                    removed: t('Score removed.', 'Punteggio rimosso.'),
                    posted: t('Your rank is #', 'Sei al posto #') + rank + '!',
                    kept: t('Your best score is still #', 'Il tuo record resta al posto #') + rank + '.',
                    outside: t('Outside the top 20. Keep playing!', 'Fuori dai primi 20. Continua a giocare!')
                })[outcome] || t('Top 20 · All time', 'Top 20 · Di sempre');
            } catch {
                status.textContent = t('Leaderboard unavailable. ', 'Classifica non disponibile. ');
                status.append(button(t('Retry', 'Riprova'), () => request(payload)));
            } finally {
                select.disabled = false;
                area.querySelectorAll('button').forEach(b => b.disabled = false);
            }
        }
        request();
    }
}
