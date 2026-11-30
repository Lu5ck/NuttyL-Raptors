// Presets: built-in and your own, how they match the current settings, and
// the file format for exporting and importing them.

import {
    DEFAULT_CONFIGURATION,
    ECO_EXTRAS,
    EFFECTS_REDUCTION,
    MAPS,
    MILITARY_TIERS,
    NUMBER_LIMITS,
    START_OPTIONS,
    TOGGLES,
    UNIT_LAUNCHERS,
    WAVES,
} from './config.js';

/** Where and how you host, not the game: presets leave these alone */
export const NOT_IN_PRESETS = ['gameMap', 'lobbyName'];
/** Every setting a preset covers */
export const PRESET_KEYS = Object.keys(DEFAULT_CONFIGURATION).filter(
    (key) => !NOT_IN_PRESETS.includes(key)
);

export const MAX_PRESET_NAME = 30;
export const MAX_USER_PRESETS = 50;
export const PRESET_FILE_TYPE = 'nuttyl-raptors-presets';

const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

// ── Renames ──────────────────────────────────────────────
// Presets, files and links made before a rename still carry the old
// names; these turn them into the current ones. Add to them, never remove.

/** Old setting → new setting, with a value map when the values changed too */
export const RENAMED_SETTINGS = {
    // The T3 unit launcher checkbox became a choice between v1 and v2
    isT3UnitLauncher: { to: 'unitLauncher', values: { true: 'v2', false: 'none' } },
};

/**
 * Waves that settings saved before them get switched on, with the version of
 * each format that first knew them: share links, export files and browser
 * storage. Before such a wave existed the game spawned its raptors by itself,
 * so older settings had them.
 */
export const WAVES_ON_BEFORE = {
    'apex-tentacles-v2': { share: 3, file: 2, storage: 2 },
};

/** The browser storage format; older stored settings get WAVES_ON_BEFORE */
export const STORAGE_FORMAT = 2;

/** `waves` with the WAVES_ON_BEFORE waves that settings this old had */
export function addWavesOnBefore(waves, format, version) {
    if (!Array.isArray(waves)) return waves;
    const list = [...waves];
    for (const [id, since] of Object.entries(WAVES_ON_BEFORE)) {
        if (version < since[format] && !list.includes(id)) list.push(id);
    }
    return list;
}

/** Old wave id → current wave id */
export const RENAMED_WAVES = {
    // Wave files merged into one file per family
    'queenling-prima': 'mini-queen',
    'queenling-secunda': 'mini-queen',
    'queenling-tertia': 'mini-queen',
    'matrona-basic': 'matrona',
    'matrona-fire': 'matrona',
    'matrona-electric': 'matrona',
    'matrona-acid': 'matrona',
    'land-assault-t4-v1': 'land-assault-raptor',
    'land-assault-t4-v2': 'land-assault-raptor',
};

/** Setting → { old value: new value } for renamed choices */
export const RENAMED_CHOICES = {};

function applyRenames(raw) {
    const input = { ...raw };
    for (const [oldKey, rename] of Object.entries(RENAMED_SETTINGS)) {
        if (!has(input, oldKey)) continue;
        const value = input[oldKey];
        delete input[oldKey];
        // A value under the new name wins
        if (has(input, rename.to)) continue;
        input[rename.to] = rename.values && has(rename.values, String(value)) ? rename.values[String(value)] : value;
    }
    for (const [key, renames] of Object.entries(RENAMED_CHOICES)) {
        if (has(input, key) && has(renames, input[key])) input[key] = renames[input[key]];
    }
    if (Array.isArray(input.waves)) {
        input.waves = [...new Set(input.waves.map((id) => (has(RENAMED_WAVES, id) ? RENAMED_WAVES[id] : id)))];
    }
    return input;
}

// ── Checking settings ────────────────────────────────────

const LABELS = {
    gameMap: 'map',
    start: 'start',
    lobbyName: 'lobby name tag',
    queenCount: 'queen count',
    queenHpMult: 'queen HP multiplier',
    raptorHpMult: 'raptor HP multiplier',
    waves: 'extra waves',
    incomeMult: 'resource income multiplier',
    buildPowerMult: 'build power multiplier',
    buildDistMult: 'build distance multiplier',
    t3AideCap: 'T3 aide cap',
    extraEco: 'extra eco',
    enabledMilitaryTiers: 'buildable military units',
    unitLauncher: 'T3 unit launcher',
    effectsReduction: 'effects reduction',
    ...Object.fromEntries(Object.entries(TOGGLES).map(([key, toggle]) => [key, toggle.label])),
};

const CHOICES = {
    gameMap: Object.keys(MAPS),
    start: Object.keys(START_OPTIONS),
    enabledMilitaryTiers: Object.keys(MILITARY_TIERS),
    effectsReduction: Object.keys(EFFECTS_REDUCTION),
    unitLauncher: ['none', ...Object.keys(UNIT_LAUNCHERS)],
    extraEco: ['none', ...Object.keys(ECO_EXTRAS)],
};

const show = (value) =>
    typeof value === 'string' ? `"${value}"` : typeof value === 'boolean' ? (value ? 'on' : 'off') : String(value);
const shown = (value) => {
    const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
    return `"${text.length > 40 ? `${text.slice(0, 40)}…` : text}"`;
};

/**
 * Turns saved, imported or shared settings into valid ones: follows
 * renames, moves numbers outside a limit to the nearest limit, and gives
 * anything else that's invalid or missing its default. `notes` says, in
 * plain words, what had to change; renames and missing settings go unsaid.
 */
export function checkConfiguration(raw) {
    const config = structuredClone(DEFAULT_CONFIGURATION);
    const notes = [];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { config, notes };
    const input = applyRenames(raw);
    const label = (key) => LABELS[key] ?? key;
    const reset = (key, problem) =>
        notes.push(`The ${label(key)} ${problem}, so it is ${show(config[key])}.`);

    for (const key of Object.keys(input)) {
        if (!has(DEFAULT_CONFIGURATION, key)) notes.push(`"${key}" isn't a setting here, so it was left out.`);
    }
    for (const [key, limit] of Object.entries(NUMBER_LIMITS)) {
        if (!has(input, key)) continue;
        const value = input[key];
        if (typeof value !== 'number' || !Number.isFinite(value)) {
            reset(key, `${shown(value)} isn't a number`);
            continue;
        }
        const whole = limit.step >= 1;
        const rounded = whole ? Math.round(value) : Math.round(value * 100) / 100;
        const fixed = Math.min(limit.max, Math.max(limit.min, rounded));
        config[key] = fixed;
        if (value > limit.max) {
            notes.push(`The ${label(key)} ${value} is above the limit of ${limit.max}, so it is ${fixed}.`);
        } else if (value < limit.min) {
            notes.push(`The ${label(key)} ${value} is below the limit of ${limit.min}, so it is ${fixed}.`);
        } else if (fixed !== value) {
            notes.push(`The ${label(key)} ${value} ${whole ? "isn't a whole number" : 'has too many decimals'}, so it is ${fixed}.`);
        }
    }
    for (const key of Object.keys(TOGGLES)) {
        if (!has(input, key)) continue;
        if (typeof input[key] === 'boolean') config[key] = input[key];
        else reset(key, `${shown(input[key])} isn't on or off`);
    }
    for (const [key, options] of Object.entries(CHOICES)) {
        if (!has(input, key)) continue;
        if (options.includes(input[key])) config[key] = input[key];
        else reset(key, `${shown(input[key])} isn't one of the options`);
    }
    if (has(input, 'lobbyName')) {
        if (typeof input.lobbyName === 'string') config.lobbyName = input.lobbyName.slice(0, 120);
        else reset('lobbyName', `${shown(input.lobbyName)} isn't text`);
    }
    if (has(input, 'waves')) {
        if (Array.isArray(input.waves)) {
            const known = WAVES.map((w) => w.id);
            for (const id of input.waves) {
                if (!known.includes(id)) notes.push(`The ${shown(id)} wave no longer exists, so it was left out.`);
            }
            config.waves = known.filter((id) => input.waves.includes(id));
        } else {
            reset('waves', `${shown(input.waves)} isn't a list of waves`);
        }
    }
    return { config, notes };
}

/** checkConfiguration without the notes */
export function sanitizeConfiguration(raw) {
    return checkConfiguration(raw).config;
}

/** Checks a preset's settings; the map and lobby name are left out unsaid */
export function checkPresetSettings(raw) {
    const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {};
    for (const key of NOT_IN_PRESETS) delete input[key];
    const { config, notes } = checkConfiguration(input);
    return { settings: presetSettings(config), notes };
}

/** The settings a preset covers, taken from a configuration */
export function presetSettings(config) {
    return Object.fromEntries(PRESET_KEYS.map((key) => [key, structuredClone(config[key])]));
}

/**
 * Everything a preset sets: what it lists, and the defaults for the rest.
 * Built-in presets list only what differs; yours list everything.
 */
export function fullPresetSettings(preset) {
    return presetSettings({ ...DEFAULT_CONFIGURATION, ...preset.configuration });
}

export function sameValue(a, b) {
    if (Array.isArray(a) && Array.isArray(b)) {
        return a.length === b.length && a.every((item) => b.includes(item));
    }
    return a === b;
}

/** Whether the settings are exactly what the preset sets */
export function matchesPreset(config, preset) {
    const settings = fullPresetSettings(preset);
    return PRESET_KEYS.every((key) => sameValue(config[key], settings[key]));
}

/** A name safe for the page and the lobby tag, or '' if nothing is left */
export function cleanPresetName(name) {
    return String(name ?? '')
        .replace(/\s+/g, ' ')
        .replace(/[\u0000-\u001f\u007f[\]]/g, '')
        .replace(/ {2,}/g, ' ')
        .trim()
        .slice(0, MAX_PRESET_NAME)
        .trim();
}

/** "16 queens, 1.5× raptor HP, 1.3× queen HP, 3 extra waves" */
export function describePreset(configuration) {
    const c = { ...DEFAULT_CONFIGURATION, ...configuration };
    const waves = c.waves.length === 0 ? 'no extra waves' : `${c.waves.length} extra wave${c.waves.length === 1 ? '' : 's'}`;
    return `${c.queenCount} queens, ${c.raptorHpMult}× raptor HP, ${c.queenHpMult}× queen HP, ${waves}`;
}

/** The JSON text of an export file holding these presets */
export function presetFile(presets) {
    return `${JSON.stringify(
        {
            type: PRESET_FILE_TYPE,
            version: 2,
            presets: presets.map((p) => ({ name: p.name, configuration: presetSettings(p.configuration) })),
        },
        null,
        2
    )}\n`;
}

/**
 * Reads an export file: { type, version, presets: [{ name, configuration }] }.
 * Every value is checked (see checkConfiguration); each preset comes back
 * with `notes` on anything that had to change.
 * Throws an Error with a message for the page when the file can't be used.
 */
export function parsePresetFile(text) {
    let data;
    try {
        data = JSON.parse(text);
    } catch {
        throw new Error("That file isn't valid JSON.");
    }
    const list = data && typeof data === 'object' && Array.isArray(data.presets) ? data.presets : null;
    if (!list || data.type !== PRESET_FILE_TYPE) {
        throw new Error("That file isn't a NuttyL Raptors preset file.");
    }
    const version = Number.isInteger(data.version) ? data.version : 1;
    const presets = [];
    for (const item of list.slice(0, MAX_USER_PRESETS)) {
        const name = cleanPresetName(item?.name);
        if (!name || !item.configuration || typeof item.configuration !== 'object') continue;
        const configuration = {
            ...item.configuration,
            waves: addWavesOnBefore(item.configuration.waves, 'file', version),
        };
        const { settings, notes } = checkPresetSettings(configuration);
        presets.push({ name, configuration: settings, notes });
    }
    if (presets.length === 0) throw new Error('That file has no presets in it.');
    return presets;
}
