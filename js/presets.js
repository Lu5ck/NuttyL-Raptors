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

/** Keeps only valid values; anything missing or invalid gets the default */
export function sanitizeConfiguration(raw) {
    const config = structuredClone(DEFAULT_CONFIGURATION);
    if (!raw || typeof raw !== 'object') return config;
    for (const [key, limit] of Object.entries(NUMBER_LIMITS)) {
        const value = raw[key];
        if (
            typeof value === 'number' &&
            value >= limit.min &&
            value <= limit.max &&
            (limit.step < 1 || Number.isInteger(value))
        ) {
            config[key] = value;
        }
    }
    for (const key of Object.keys(TOGGLES)) {
        if (typeof raw[key] === 'boolean') config[key] = raw[key];
    }
    if (has(MAPS, raw.gameMap)) config.gameMap = raw.gameMap;
    if (has(START_OPTIONS, raw.start)) config.start = raw.start;
    if (has(MILITARY_TIERS, raw.enabledMilitaryTiers)) {
        config.enabledMilitaryTiers = raw.enabledMilitaryTiers;
    }
    if (has(EFFECTS_REDUCTION, raw.effectsReduction)) {
        config.effectsReduction = raw.effectsReduction;
    }
    if (raw.unitLauncher === 'none' || has(UNIT_LAUNCHERS, raw.unitLauncher)) {
        config.unitLauncher = raw.unitLauncher;
    }
    if (raw.extraEco === 'none' || has(ECO_EXTRAS, raw.extraEco)) {
        config.extraEco = raw.extraEco;
    }
    if (typeof raw.lobbyName === 'string') config.lobbyName = raw.lobbyName.slice(0, 120);
    if (Array.isArray(raw.waves)) {
        config.waves = WAVES.map((w) => w.id).filter((id) => raw.waves.includes(id));
    }
    return config;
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
            version: 1,
            presets: presets.map((p) => ({ name: p.name, configuration: presetSettings(p.configuration) })),
        },
        null,
        2
    )}\n`;
}

/**
 * Reads an export file: { type, version, presets: [{ name, configuration }] }.
 * Every value is checked; invalid or missing settings get the defaults.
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
    const presets = [];
    for (const item of list.slice(0, MAX_USER_PRESETS)) {
        const name = cleanPresetName(item?.name);
        if (!name || !item.configuration || typeof item.configuration !== 'object') continue;
        presets.push({ name, configuration: presetSettings(sanitizeConfiguration(item.configuration)) });
    }
    if (presets.length === 0) throw new Error('That file has no presets in it.');
    return presets;
}
