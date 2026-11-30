// Share links: a preset packed into a few bytes after "#p=" in the address.
//
// The layout is a contract with every link ever shared. Never change what
// an existing version means: to add or change settings, add a version with
// its own frozen tables and keep reading the old ones. Settings a version
// doesn't carry get their defaults; renames and limits are handled by the
// same checks as imported files (checkPresetSettings).

import { decodeBytes, encodeBytes } from './encode.js';
import { addWavesOnBefore, checkPresetSettings, cleanPresetName } from './presets.js';

export const SHARE_VERSION = 3;

/** Version 1, frozen: the order of each list is part of the format */
const V1 = {
    waves: [
        'hive-assault-basic',
        'land-swarmer-t3',
        'air-scout-t2',
        'land-assault-raptor',
        'evolved-motort4',
        'hive-assault-heavy',
        'matrona',
        'mini-queen',
        'arm-com-boss',
        'hive-assault-superheavy',
        'consort',
        'air-kamikaze-t2',
        'doombringer',
    ],
    toggles: [
        'isCrossFactionT2',
        'isDefencesT4',
        'isRFLRPCRebalance',
        'isRFLRPCT4',
        'isTumbleweedLauncher',
        'isMegaNuke',
        'isT3GeoWalls',
        'isReducedDeathEffects',
    ],
    start: ['No rush', 'No rush solo', 'Zero grace', 'Surrounded'],
    military: ['None', 'T3', 'T2-T3', 'T1-T3'],
    effects: ['Off', 'Light', 'Medium', 'Heavy'],
    launcher: ['none', 'v1', 'v2'],
    eco: ['none', 't4', 'upgradable'],
    /** Multipliers, stored in hundredths as 16-bit numbers */
    multipliers: ['queenHpMult', 'raptorHpMult', 'incomeMult', 'buildPowerMult', 'buildDistMult'],
};
/** Version 2, frozen: version 1 plus Cortex and Legion commander XP sharing */
const V2 = {
    ...V1,
    toggles: [...V1.toggles, 'isCorComXp', 'isLegComXp'],
};

/** Version 3, frozen: version 2 plus the Apex v2 tentacles wave */
const V3 = {
    ...V2,
    waves: [...V2.waves, 'apex-tentacles-v2'],
};

/** Every version links may carry; the newest writes new links */
const VERSIONS = { 1: V1, 2: V2, 3: V3 };

// Byte layout, the same in versions 1 to 3:
//  0      version
//  1      queen count
//  2-11   the five multipliers, hundredths, big-endian
//  12     T3 aide cap
//  13-14  extra waves, one bit each (the version's waves)
//  15-16  on/off settings, one bit each (the version's toggles)
//  17     start (bits 0-1), military units (2-3), effects reduction (4-5)
//  18     unit launcher (bits 0-1), extra eco (2-3)
//  19-    preset name, UTF-8
const HEADER = 19;

const DAMAGED = "This share link is damaged or incomplete, so it can't be opened.";

const bitmask = (list, isOn) => list.reduce((mask, item, i) => (isOn(item) ? mask | (1 << i) : mask), 0);

/** The code that goes after "#p=" for a preset */
export function shareCode(name, settings) {
    const T = VERSIONS[SHARE_VERSION];
    const bytes = [SHARE_VERSION, settings.queenCount];
    for (const key of T.multipliers) {
        const hundredths = Math.round(settings[key] * 100);
        bytes.push(hundredths >> 8, hundredths & 0xff);
    }
    bytes.push(settings.t3AideCap);
    const waves = bitmask(T.waves, (id) => settings.waves.includes(id));
    const toggles = bitmask(T.toggles, (key) => settings[key]);
    bytes.push(waves >> 8, waves & 0xff, toggles >> 8, toggles & 0xff);
    bytes.push(
        T.start.indexOf(settings.start) |
            (T.military.indexOf(settings.enabledMilitaryTiers) << 2) |
            (T.effects.indexOf(settings.effectsReduction) << 4)
    );
    bytes.push(T.launcher.indexOf(settings.unitLauncher) | (T.eco.indexOf(settings.extraEco) << 2));
    bytes.push(...new TextEncoder().encode(cleanPresetName(name)));
    return encodeBytes(Uint8Array.from(bytes));
}

/**
 * Reads a share code back into { name, settings, notes }. Throws an Error
 * with a message for the page when the code can't be used.
 */
export function readShareCode(code) {
    let bytes;
    try {
        bytes = decodeBytes(code);
    } catch {
        throw new Error(DAMAGED);
    }
    if (bytes.length === 0) throw new Error(DAMAGED);
    const version = bytes[0];
    if (version > SHARE_VERSION) {
        throw new Error('This share link is from a newer version of the configurator. Reload the page and open it again.');
    }
    const T = VERSIONS[version];
    if (!T || bytes.length < HEADER) throw new Error(DAMAGED);

    const u16 = (i) => (bytes[i] << 8) | bytes[i + 1];
    const pick = (list, index) => (index < list.length ? list[index] : `option ${index}`);
    const raw = { queenCount: bytes[1], t3AideCap: bytes[12] };
    T.multipliers.forEach((key, i) => {
        raw[key] = u16(2 + i * 2) / 100;
    });
    const waves = u16(13);
    raw.waves = addWavesOnBefore(
        T.waves.filter((_id, i) => waves & (1 << i)),
        'share',
        version
    );
    const toggles = u16(15);
    T.toggles.forEach((key, i) => {
        raw[key] = Boolean(toggles & (1 << i));
    });
    raw.start = pick(T.start, bytes[17] & 3);
    raw.enabledMilitaryTiers = pick(T.military, (bytes[17] >> 2) & 3);
    raw.effectsReduction = pick(T.effects, (bytes[17] >> 4) & 3);
    raw.unitLauncher = pick(T.launcher, bytes[18] & 3);
    raw.extraEco = pick(T.eco, (bytes[18] >> 2) & 3);

    let name;
    try {
        name = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(HEADER));
    } catch {
        throw new Error(DAMAGED);
    }
    const { settings, notes } = checkPresetSettings(raw);
    return { name: cleanPresetName(name) || 'Shared preset', settings, notes };
}

/** The share code in an address's "#p=..." part, or null */
export function shareCodeFromHash(hash) {
    const code = new URLSearchParams(String(hash).replace(/^#/, '')).get('p');
    return code === null ? null : code;
}

/** A link to this page that opens the preset */
export function shareLink(name, settings, page = location) {
    return `${page.origin}${page.pathname}#p=${shareCode(name, settings)}`;
}
