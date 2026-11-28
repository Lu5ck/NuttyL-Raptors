// Turns a configuration into lobby commands: plain commands, then the Lua
// tweaks packed into as few !bset tweakdefsN / tweakunitsN slots as fit.
// Adapted from the NuttyB CE Configurator (Apache License 2.0); see NOTICE.

import {
    BASE_COMMANDS,
    BASE_TWEAKS,
    COMMAND_PREFIX_RESERVE,
    ECO_EXTRAS,
    DEFAULT_LUA_PRIORITY,
    EFFECTS_REDUCTION,
    LUA_PRIORITIES,
    MAPS,
    MAX_PASTE_SIZE,
    MAX_SLOT_SIZE,
    MAX_SLOTS_PER_TYPE,
    MILITARY_TIERS,
    START_OPTIONS,
    TOGGLES,
    UNIT_LAUNCHERS,
    WAVES,
} from './config.js';
import { encode } from './encode.js';
import { minify } from './minify.js';

// ── Lobby name ───────────────────────────────────────────

function tagNumber(value) {
    // Lobby names read better without dots: 1.3 -> 1_3
    return String(value).replace('.', '_');
}

/** The name tag used when the lobby name field is left empty */
export function getDefaultLobbyNameTag(config, presetName) {
    const preset = presetName ? `[${presetName}]` : '';
    const hp = `[${tagNumber(config.queenHpMult)}x QHP ${tagNumber(config.raptorHpMult)}x HP]`;
    return `${preset}${hp}[No Mex]`;
}

// ── Command templates ────────────────────────────────────
// $name$ is required; $?...?$ is dropped when any $name$ inside it is empty.

const OPTIONAL_SECTION = /\$\?(.*?)\?\$/g;
const VARIABLE = /\$(\w+)\$/g;

export function interpolateCommand(template, context) {
    let result = template.replaceAll(OPTIONAL_SECTION, (_m, content) => {
        const names = [...content.matchAll(VARIABLE)].map((m) => m[1]);
        const present = names.every(
            (name) => context[name] !== undefined && context[name] !== ''
        );
        return present
            ? content.replaceAll(VARIABLE, (_v, name) => context[name])
            : '';
    });
    result = result.replaceAll(VARIABLE, (_m, name) => {
        const value = context[name];
        if (value === undefined || value === '') {
            throw new Error(`Missing value for $${name}$`);
        }
        return value;
    });
    return result.replaceAll(/\s{2,}/g, ' ').trim();
}

function buildTemplateContext(config, presetName) {
    let lobbyName = config.lobbyName?.trim() ?? '';
    if (!lobbyName) lobbyName = getDefaultLobbyNameTag(config, presetName);
    // The template wraps the tag in brackets itself
    if (lobbyName.startsWith('[') && lobbyName.endsWith(']')) {
        lobbyName = lobbyName.slice(1, -1);
    }
    return {
        lobbyName,
        incomeMult: String(config.incomeMult),
        buildDistMult: String(config.buildDistMult),
        buildPowerMult: String(config.buildPowerMult),
        queenCount: String(config.queenCount),
    };
}

// ── Configuration → commands and Lua references ──────────

/**
 * Lists the commands and Lua references a configuration needs. A reference
 * is a path, optionally followed by template values: `lua/x.template.lua{A=1}`.
 */
export function getMappedData(config) {
    const commands = [
        ...BASE_COMMANDS,
        ...(MAPS[config.gameMap] ?? []),
        ...(START_OPTIONS[config.start]?.commands ?? []),
    ];
    const tweakdefs = [
        ...BASE_TWEAKS.tweakdefs,
        `lua/raptor-hp.template.lua{HP_MULTIPLIER=${config.raptorHpMult}}`,
        `lua/queen-hp.template.lua{HP_MULTIPLIER=${config.queenHpMult}}`,
        `lua/builders-t3.template.lua{T3_AIDE_CAP=${config.t3AideCap}}`,
    ];
    const tweakunits = [...BASE_TWEAKS.tweakunits];

    const selectedWaves = new Set(config.waves);
    for (const wave of WAVES) {
        if (selectedWaves.has(wave.id)) tweakdefs.push(wave.file);
    }

    const military = MILITARY_TIERS[config.enabledMilitaryTiers];
    if (military) tweakdefs.push(military);

    const launcher = UNIT_LAUNCHERS[config.unitLauncher];
    if (launcher) tweakdefs.push(launcher.tweakdefs);

    const eco = ECO_EXTRAS[config.extraEco];
    if (eco) tweakdefs.push(eco.tweakdefs);

    for (const [key, toggle] of Object.entries(TOGGLES)) {
        if (!config[key]) continue;
        if (toggle.tweakdefs) tweakdefs.push(toggle.tweakdefs);
        if (toggle.tweakunits) tweakunits.push(toggle.tweakunits);
    }

    const effects = EFFECTS_REDUCTION[config.effectsReduction];
    if (effects) tweakdefs.push(effects);

    return { commands, tweakdefs, tweakunits };
}

/** Strips template values from a reference: the file path alone */
export function cleanLuaPath(ref) {
    return ref.replace(/\{[^}]*\}$/, '');
}

/** Every Lua file the configurator could ever need, for preloading */
export function allLuaPaths() {
    const refs = [
        ...BASE_TWEAKS.tweakdefs,
        ...BASE_TWEAKS.tweakunits,
        'lua/raptor-hp.template.lua',
        'lua/queen-hp.template.lua',
        'lua/builders-t3.template.lua',
        ...WAVES.map((w) => w.file),
        ...Object.values(MILITARY_TIERS),
        ...Object.values(EFFECTS_REDUCTION),
        ...Object.values(TOGGLES).flatMap((t) => [t.tweakdefs, t.tweakunits]),
        ...Object.values(UNIT_LAUNCHERS).map((l) => l.tweakdefs),
        ...Object.values(ECO_EXTRAS).map((e) => e.tweakdefs),
    ];
    return [...new Set(refs.filter(Boolean).map(cleanLuaPath))];
}

/** Reads a reference and fills its TPL_ placeholders */
export function resolveLuaReference(ref, luaFiles) {
    const match = ref.match(/^([^{]+)(?:\{([^}]+)\})?$/);
    if (!match) throw new Error(`Bad Lua reference: ${ref}`);
    const [, path, values] = match;
    let source = luaFiles.get(path);
    if (source === undefined) throw new Error(`Lua file not loaded: ${path}`);
    for (const pair of values ? values.split(',') : []) {
        const [name, value] = pair.split('=').map((s) => s.trim());
        source = source.replaceAll(`TPL_${name}`, value);
    }
    const leftover = source.match(/TPL_\w+/);
    if (leftover) throw new Error(`${path} needs a value for ${leftover[0]}`);
    return source;
}

// ── Slot packing ─────────────────────────────────────────

/** Splits off a file's first comment line, which becomes part of the slot title */
export function extractFirstComment(content) {
    const lines = content.split('\n');
    const index = lines.findIndex((line) => line.trim() !== '');
    if (index === -1 || !lines[index].trim().startsWith('--')) {
        return { firstComment: '', remaining: content };
    }
    return {
        firstComment: lines[index].trim().replace(/^--+\s*/, ''),
        remaining: [...lines.slice(0, index), ...lines.slice(index + 1)].join('\n'),
    };
}

/** A tweakunits file that is a bare table must have a slot to itself */
function isPlainTable(content) {
    const code = content.replaceAll(/^(\s*--[^\n]*\n)*/g, '').trimStart();
    return code.startsWith('{') || code.startsWith('return {');
}

function slotName(type, index) {
    return index === 0 ? type : `${type}${index}`;
}

function buildSlotContent(sources, firstComments, code) {
    const manifest = `-- Source: ${JSON.stringify(sources)}`;
    return firstComments.length > 0
        ? `-- ${firstComments.join('-')}\n${manifest}\n${code}`
        : `${manifest}\n${code}`;
}

const minifyCache = new Map();
function minifyCached(code) {
    if (!minifyCache.has(code)) minifyCache.set(code, minify(code));
    return minifyCache.get(code);
}

/**
 * Packs sources, in the order given, into as few slots as fit. Each slot
 * starts with the sources' first comments and a list of the sources.
 */
export function packLuaSources(sources, type) {
    const slots = [];
    let current = null;
    const maxPayload = MAX_SLOT_SIZE - COMMAND_PREFIX_RESERVE;

    for (const source of sources) {
        const { firstComment, remaining } = extractFirstComment(source.content);
        const code = minifyCached(remaining);
        const plain = type === 'tweakunits' && isPlainTable(remaining);
        const comments = firstComment ? [firstComment] : [];

        let fits = false;
        if (current && !current.plain && !plain) {
            const content = buildSlotContent(
                [...current.sources, source.path],
                [...current.firstComments, ...comments],
                `${current.code}\n${code}`
            );
            fits = encode(content).length <= maxPayload;
        }

        if (fits) {
            current.sources.push(source.path);
            current.firstComments.push(...comments);
            current.code += `\n${code}`;
            current.readable += `\n\n${remaining.trim()}`;
        } else {
            if (current) slots.push(current);
            current = {
                sources: [source.path],
                firstComments: comments,
                code,
                readable: remaining.trim(),
                plain,
            };
        }
    }
    if (current) slots.push(current);

    if (slots.length > MAX_SLOTS_PER_TYPE) {
        throw new Error(
            `This needs ${slots.length} ${type} slots, but the game has ${MAX_SLOTS_PER_TYPE}. Turn some options off.`
        );
    }

    return slots.map((slot, index) => {
        const content = buildSlotContent(slot.sources, slot.firstComments, slot.code);
        const command = `!bset ${slotName(type, index)} ${encode(content)}`;
        if (command.length > MAX_SLOT_SIZE) {
            throw new Error(
                `${slot.sources[0]} is too large for one slot (${command.length} > ${MAX_SLOT_SIZE} characters)`
            );
        }
        return {
            type,
            command,
            slot: {
                index,
                name: slotName(type, index),
                sources: slot.sources,
                content: buildSlotContent(slot.sources, slot.firstComments, slot.readable),
            },
        };
    });
}

// ── Paste parts ──────────────────────────────────────────

const byteLength = (text) => new TextEncoder().encode(text).length;

/**
 * Splits commands, in order, into parts the lobby chat takes in one paste.
 * A command is never cut; a part holds whole lines joined by newlines.
 */
export function splitIntoParts(commands, maxBytes = MAX_PASTE_SIZE) {
    const parts = [];
    let current = [];
    let size = 0;
    for (const command of commands) {
        const bytes = byteLength(command);
        const added = current.length > 0 ? bytes + 1 : bytes; // + newline
        if (current.length > 0 && size + added > maxBytes) {
            parts.push(current.join('\n'));
            current = [command];
            size = bytes;
        } else {
            current.push(command);
            size += added;
        }
    }
    if (current.length > 0) parts.push(current.join('\n'));
    return parts;
}

function priorityOf(ref) {
    return LUA_PRIORITIES[cleanLuaPath(ref)] ?? DEFAULT_LUA_PRIORITY;
}

function resolveSorted(refs, luaFiles) {
    return refs
        .map((ref) => ({
            path: ref,
            content: resolveLuaReference(ref, luaFiles).trim(),
            priority: priorityOf(ref),
        }))
        .toSorted((a, b) => a.priority - b.priority);
}

/**
 * Builds every lobby command for a configuration.
 * @param config the configuration
 * @param luaFiles Map of path → Lua source
 * @param presetName active preset, used in the default lobby name
 */
export function generateCommands(config, luaFiles, presetName) {
    const mapped = getMappedData(config);
    const context = buildTemplateContext(config, presetName);
    const plain = mapped.commands
        .map((cmd) => (cmd.includes('$') ? interpolateCommand(cmd, context) : cmd))
        // !preset resets lobby settings, so it goes first
        .toSorted(
            (a, b) => Number(!a.startsWith('!preset')) - Number(!b.startsWith('!preset'))
        )
        .map((command) => ({ type: 'command', command }));

    const tweakdefs = packLuaSources(resolveSorted(mapped.tweakdefs, luaFiles), 'tweakdefs');
    const tweakunits = packLuaSources(resolveSorted(mapped.tweakunits, luaFiles), 'tweakunits');

    const commands = [...plain, ...tweakdefs, ...tweakunits];
    const lines = commands.map((c) => c.command);
    return {
        commands,
        text: lines.join('\n'),
        parts: splitIntoParts(lines),
        slotUsage: {
            tweakdefs: { used: tweakdefs.length, total: MAX_SLOTS_PER_TYPE },
            tweakunits: { used: tweakunits.length, total: MAX_SLOTS_PER_TYPE },
        },
    };
}
