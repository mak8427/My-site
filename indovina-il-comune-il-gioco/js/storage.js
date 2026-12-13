const PREFIX = 'guess-prov:v1';
const LEGACY_SESSION_KEY = 'torino-comuni:v1:session';
const LEGACY_BEST_TIME_KEY = 'torino-comuni:v1:best-time';
const LEGACY_BEST_SCORE_KEY = 'torino-comuni:v1:best-score';
const LEGACY_BEST_KEY = 'torino-comuni:v1:best';
const LAST_PROVINCE_KEY = `${PREFIX}:last-province`;
const LAST_PROVINCE_INFO_KEY = `${PREFIX}:last-province-info`;
const COUNTRY_KEY = `${PREFIX}:country`;
const LANGUAGE_KEY = `${PREFIX}:language`;

function readJson(key, fallback) {
    try {
        const raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch {
        return fallback;
    }
}

function writeJson(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* Session only. */ }
}

function provinceKey(kind, provinceCode) {
    return `${PREFIX}:${kind}:${provinceCode}`;
}

export function loadSession(provinceCode) {
    if (provinceCode === '001') {
        return readJson(provinceKey('session', provinceCode), readJson(LEGACY_SESSION_KEY, null));
    }
    return readJson(provinceKey('session', provinceCode), null);
}

export function saveSession(provinceCode, value) {
    writeJson(provinceKey('session', provinceCode), value);
    if (provinceCode === '001') {
        try { window.localStorage.removeItem(LEGACY_SESSION_KEY); } catch { /* Storage unavailable. */ }
    }
}

export function clearSession(provinceCode) {
    try { window.localStorage.removeItem(provinceKey('session', provinceCode)); } catch { return; }
    if (provinceCode === '001') {
        try { window.localStorage.removeItem(LEGACY_SESSION_KEY); } catch { /* Storage unavailable. */ }
    }
}

export function loadBestTime(provinceCode) {
    if (provinceCode === '001') {
        return readJson(provinceKey('best-time', provinceCode), readJson(LEGACY_BEST_TIME_KEY, readJson(LEGACY_BEST_KEY, null)));
    }
    return readJson(provinceKey('best-time', provinceCode), null);
}

export function saveBestTime(provinceCode, value) {
    writeJson(provinceKey('best-time', provinceCode), value);
}

export function loadBestScore(provinceCode) {
    if (provinceCode === '001') {
        return readJson(provinceKey('best-score', provinceCode), readJson(LEGACY_BEST_SCORE_KEY, null));
    }
    return readJson(provinceKey('best-score', provinceCode), null);
}

export function saveBestScore(provinceCode, value) {
    writeJson(provinceKey('best-score', provinceCode), value);
}

export function loadLastProvince(defaultProvinceCode) {
    try { return window.localStorage.getItem(LAST_PROVINCE_KEY) || defaultProvinceCode; } catch { return defaultProvinceCode; }
}

export function saveLastProvince(provinceCode) {
    try { window.localStorage.setItem(LAST_PROVINCE_KEY, provinceCode); } catch { /* Session only. */ }
}

export function loadCountry() {
    try { return window.localStorage.getItem(COUNTRY_KEY) || ''; } catch { return ''; }
}

export function saveCountry(country) {
    try { window.localStorage.setItem(COUNTRY_KEY, country); } catch { /* Session only. */ }
}

export function loadLastProvinceInfo(expectedCode) {
    const info = readJson(LAST_PROVINCE_INFO_KEY, null);
    if (info && info.provinceCode === expectedCode && info.assets?.metadata && info.assets?.aliases &&
        info.assets?.municipalities && info.assets?.outline) {
        return info;
    }
    return null;
}

export function saveLastProvinceInfo(province) {
    writeJson(LAST_PROVINCE_INFO_KEY, {
        provinceCode: province.provinceCode,
        country: province.country || 'it',
        kind: province.kind || 'municipalities',
        label: province.label,
        sigla: province.sigla,
        slug: province.slug,
        assets: province.assets
    });
}

export function loadLanguage(defaultLanguage = 'en') {
    try { return window.localStorage.getItem(LANGUAGE_KEY) || defaultLanguage; } catch { return defaultLanguage; }
}

export function saveLanguage(language) {
    try { window.localStorage.setItem(LANGUAGE_KEY, language); } catch { /* Session only. */ }
}
