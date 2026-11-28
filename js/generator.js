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
    CHOBBY_BATCH_BYTES,
    CHOBBY_BATCH_SECONDS,
    FLOOD_BURST,
    FLOOD_HEADROOM,
    FLOOD_REFILL_SECONDS,
    MAX_SLOT_SIZE,
    MAX_SLOTS_PER_TYPE,
    MILITARY_TIERS,
    PACKET_BYTES,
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

// ── Pasting within the lobby flood limit ─────────────────

const byteLength = (text) => new TextEncoder().encode(text).length;

/** Most messages a paste may use: the burst minus what the lobby needs */
const USABLE_ALLOWANCE = FLOOD_BURST - FLOOD_HEADROOM;

/** Messages Teiserver may count for one chat line: one per packet */
export function messageCost(line) {
    // Sent as "SAYBATTLE <line>\n"
    return Math.max(1, Math.ceil((byteLength(line) + 11) / PACKET_BYTES));
}

/**
 * When Chobby sends each line of a paste, in seconds after pasting: all at
 * once, or for a paste over CHOBBY_BATCH_BYTES, in batches grouped the way
 * Interface:SayBattleThrottled groups them.
 */
export function chobbySchedule(lines) {
    if (byteLength(lines.join('\n')) <= CHOBBY_BATCH_BYTES) {
        return lines.length > 0 ? [{ at: 0, lines }] : [];
    }
    const batches = [];
    let current = [];
    let size = 0;
    for (const line of lines) {
        const lineSize = byteLength(line) + 1;
        if (size + lineSize > CHOBBY_BATCH_BYTES && current.length > 0) {
            batches.push(current);
            current = [];
            size = 0;
        }
        current.push(line);
        size += lineSize;
    }
    if (current.length > 0) batches.push(current);
    return batches.map((batch, i) => ({ at: i * CHOBBY_BATCH_SECONDS, lines: batch }));
}

/**
 * Follows Teiserver's allowance through a paste, sending each batch's
 * messages at the same instant (the worst case). `start` is the allowance
 * when pasting. Returns the lowest it gets, what is left when the last
 * batch goes out, and how long Chobby takes to send everything.
 */
export function simulateFlood(lines, start = USABLE_ALLOWANCE) {
    let allowance = start;
    let lowest = start;
    let time = 0;
    for (const batch of chobbySchedule(lines)) {
        allowance = Math.min(USABLE_ALLOWANCE, allowance + (batch.at - time) / FLOOD_REFILL_SECONDS);
        time = batch.at;
        for (const line of batch.lines) allowance -= messageCost(line);
        lowest = Math.min(lowest, allowance);
    }
    return { lowest, left: allowance, duration: time };
}

/**
 * Splits commands, in order, into pastes that each stay within the flood
 * limit, and works out how long to wait after one paste before the next:
 * until Chobby has sent the previous one (a new large paste cancels the
 * rest of the last) and the allowance has refilled enough.
 * Usually everything fits in one paste.
 */
export function planPastes(lines) {
    const fits = (part) => simulateFlood(part).lowest >= 0;
    const groups = [];
    let current = [];
    for (const line of lines) {
        if (current.length > 0 && !fits([...current, line])) {
            groups.push(current);
            current = [line];
        } else {
            current.push(line);
        }
    }
    if (current.length > 0) groups.push(current);

    const pastes = [];
    let previous = null;
    for (const group of groups) {
        // Allowance this paste needs: what it uses at its lowest point
        const needed = USABLE_ALLOWANCE - simulateFlood(group).lowest;
        let wait = 0;
        let start = USABLE_ALLOWANCE;
        if (previous) {
            const refill = Math.max(0, needed - previous.left) * FLOOD_REFILL_SECONDS;
            // At least a second after Chobby sends the previous paste's last batch
            wait = Math.ceil(previous.duration + Math.max(1, refill));
            // The least it can start with after that wait
            start = needed;
        }
        const run = simulateFlood(group, start);
        pastes.push({
            text: group.join('\n'),
            lines: group.length,
            waitSeconds: wait,
            sendSeconds: run.duration,
        });
        previous = run;
    }
    return pastes;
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
        pastes: planPastes(lines),
        slotUsage: {
            tweakdefs: { used: tweakdefs.length, total: MAX_SLOTS_PER_TYPE },
            tweakunits: { used: tweakunits.length, total: MAX_SLOTS_PER_TYPE },
        },
    };
}
