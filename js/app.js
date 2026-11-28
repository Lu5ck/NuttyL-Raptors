import {
    DEFAULT_CONFIGURATION,
    DEFAULT_REF,
    ECO_EXTRAS,
    EFFECTS_REDUCTION,
    MAPS,
    MILITARY_TIERS,
    MINI_BOSSES_WAVES,
    NUMBER_LIMITS,
    PRESETS,
    REPOSITORY,
    START_OPTIONS,
    TOGGLES,
    UNIT_LAUNCHERS,
    WAVES,
} from './config.js';
import {
    allLuaPaths,
    generateCommands,
    getDefaultLobbyNameTag,
} from './generator.js';
import { formatWindow, resolveWindow } from './schedule.js';

const STORAGE_KEY = 'nuttyl-configurator';
/** Right edge of the wave timeline, in anger */
const TIMELINE_MAX = 200;
const TIMELINE_TICKS = [0, 50, 100, 150, 200];

const ref = new URLSearchParams(location.search).get('ref') || DEFAULT_REF;
const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');
const RAW_BASE = `https://raw.githubusercontent.com/${REPOSITORY}/${encodePath(ref)}/`;

// ── Small DOM helper ─────────────────────────────────────

function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
        if (value === undefined || value === null || value === false) continue;
        if (key === 'class') el.className = value;
        else if (key === 'text') el.textContent = value;
        else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
        else if (key in el && typeof value !== 'string') el[key] = value;
        else el.setAttribute(key, value === true ? '' : value);
    }
    for (const child of children.flat()) {
        if (child === null || child === undefined || child === false) continue;
        el.append(child instanceof Node ? child : document.createTextNode(child));
    }
    return el;
}

let idCounter = 0;
const uid = (prefix) => `${prefix}-${++idCounter}`;

// ── State ────────────────────────────────────────────────

const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

/** Keeps only valid values from saved settings; anything else gets the default */
function sanitize(raw) {
    const config = structuredClone(DEFAULT_CONFIGURATION);
    if (!raw || typeof raw !== 'object') return config;
    for (const [key, limit] of Object.entries(NUMBER_LIMITS)) {
        const value = raw[key];
        if (typeof value === 'number' && value >= limit.min && value <= limit.max) {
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

function loadConfiguration() {
    try {
        return sanitize(JSON.parse(localStorage.getItem(STORAGE_KEY)));
    } catch {
        return structuredClone(DEFAULT_CONFIGURATION);
    }
}

function saveConfiguration() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
        // Storage can be blocked; the page still works without it
    }
}

let config = loadConfiguration();
let luaFiles = null;
let loadState = { status: 'loading' };
/** Functions that copy config values back into the inputs */
const syncers = [];

function sameValue(a, b) {
    if (Array.isArray(a) && Array.isArray(b)) {
        return a.length === b.length && a.every((item) => b.includes(item));
    }
    return a === b;
}

function activePreset() {
    return PRESETS.find((preset) =>
        Object.entries(preset.configuration).every(([key, value]) => sameValue(config[key], value))
    );
}

function setConfig(changes, { syncInputs = false } = {}) {
    config = { ...config, ...changes };
    saveConfiguration();
    if (syncInputs) for (const sync of syncers) sync();
    refresh();
}

// ── Controls ─────────────────────────────────────────────

function roundTo(value, step) {
    return step >= 1 ? Math.round(value) : Math.round(value * 100) / 100;
}

function numberField(key, label, hint) {
    const limit = NUMBER_LIMITS[key];
    const id = uid(key);
    const hintId = `${id}-hint`;
    const error = h('span', { class: 'field-error', hidden: true });
    const input = h('input', {
        type: 'number',
        id,
        inputmode: 'decimal',
        min: String(limit.min),
        max: String(limit.max),
        step: String(limit.step),
        'aria-describedby': hintId,
    });
    const isValid = (value) =>
        input.value.trim() !== '' &&
        Number.isFinite(value) &&
        value >= limit.min &&
        value <= limit.max &&
        (limit.step < 1 || Number.isInteger(value));
    const showError = (show) => {
        input.setAttribute('aria-invalid', String(show));
        error.hidden = !show;
        error.textContent = show
            ? `Enter ${limit.step >= 1 ? 'a whole number' : 'a number'} from ${limit.min} to ${limit.max}`
            : '';
    };
    input.addEventListener('input', () => {
        const value = Number(input.value);
        if (isValid(value)) {
            showError(false);
            setConfig({ [key]: roundTo(value, limit.step) });
        } else {
            // A half-typed number such as "1." reads as empty; only flag
            // a complete number that is out of range
            showError(input.value.trim() !== '');
        }
    });
    // On leaving the field, put back the last valid value
    input.addEventListener('change', () => {
        input.value = String(config[key]);
        showError(false);
    });
    const sync = () => {
        input.value = String(config[key]);
        showError(false);
    };
    sync();
    syncers.push(sync);
    return h(
        'div',
        { class: 'field' },
        h('label', { class: 'field-label', for: id, text: label }),
        input,
        h('span', { class: 'field-hint', id: hintId, text: hint }),
        error
    );
}

function selectField(key, label, options, hint) {
    const id = uid(key);
    const select = h(
        'select',
        { id, onchange: () => setConfig({ [key]: select.value }) },
        options.map((option) => h('option', { value: option, text: option }))
    );
    const sync = () => {
        select.value = config[key];
    };
    sync();
    syncers.push(sync);
    return h(
        'div',
        { class: 'field' },
        h('label', { class: 'field-label', for: id, text: label }),
        select,
        hint && h('span', { class: 'field-hint', text: hint })
    );
}

function segmentedField(key, label, options, describe) {
    const name = uid(key);
    const description = h('span', { class: 'field-hint' });
    const inputs = options.map((option) =>
        h('input', {
            type: 'radio',
            name,
            value: option,
            onchange: () => setConfig({ [key]: option }),
        })
    );
    const sync = () => {
        for (const input of inputs) input.checked = input.value === config[key];
        description.textContent = describe(config[key]);
    };
    const group = h(
        'fieldset',
        { class: 'segmented' },
        h('legend', { text: label }),
        options.map((option, i) => h('label', {}, inputs[i], option))
    );
    sync();
    syncers.push(sync);
    return h(
        'div',
        { class: 'field' },
        h('span', { class: 'field-label', 'aria-hidden': 'true', text: label }),
        group,
        description
    );
}

function checkbox(key) {
    const toggle = TOGGLES[key];
    const input = h('input', {
        type: 'checkbox',
        onchange: () => setConfig({ [key]: input.checked }),
    });
    const sync = () => {
        input.checked = config[key];
    };
    sync();
    syncers.push(sync);
    return h(
        'label',
        { class: 'check' },
        input,
        h('span', { class: 'check-label', text: toggle.label }),
        h('span', { class: 'check-description', text: toggle.description })
    );
}

/** One of a set of checkboxes where ticking one unticks the others */
function choiceCheckbox(key, choices, id) {
    const choice = choices[id];
    const input = h('input', {
        type: 'checkbox',
        onchange: () => setConfig({ [key]: input.checked ? id : 'none' }, { syncInputs: true }),
    });
    const sync = () => {
        input.checked = config[key] === id;
    };
    sync();
    syncers.push(sync);
    return h(
        'label',
        { class: 'check' },
        input,
        h('span', { class: 'check-label', text: choice.label }),
        h('span', { class: 'check-description', text: choice.description })
    );
}

function card(title, ...children) {
    return h('section', { class: 'card' }, h('h2', { text: title }), h('div', { class: 'stack' }, ...children));
}

// ── Sections ─────────────────────────────────────────────

let presetButtons = [];

function presetsSection() {
    presetButtons = PRESETS.map((preset) =>
        h(
            'button',
            {
                type: 'button',
                class: 'preset',
                'data-preset': preset.id,
                'aria-pressed': 'false',
                onclick: () => setConfig(structuredClone(preset.configuration), { syncInputs: true }),
            },
            h('span', { class: 'preset-name' }, preset.name, h('span', { class: 'preset-state' })),
            h('span', { class: 'preset-description', text: preset.description })
        )
    );
    return h(
        'section',
        { class: 'card' },
        h('h2', { text: 'Presets' }),
        h('div', { class: 'presets' }, presetButtons)
    );
}

function refreshPresets() {
    const active = activePreset();
    PRESETS.forEach((preset, i) => {
        const isActive = preset === active;
        presetButtons[i].setAttribute('aria-pressed', String(isActive));
        presetButtons[i].querySelector('.preset-state').textContent = isActive ? 'Selected' : '';
    });
}

let lobbyInput;

function lobbyNameField() {
    const id = uid('lobby');
    lobbyInput = h('input', {
        type: 'text',
        id,
        maxlength: '120',
        autocomplete: 'off',
        oninput: () => setConfig({ lobbyName: lobbyInput.value }),
    });
    const sync = () => {
        lobbyInput.value = config.lobbyName;
    };
    sync();
    syncers.push(sync);
    return h(
        'div',
        { class: 'field' },
        h('label', { class: 'field-label', for: id, text: 'Lobby name tag' }),
        h(
            'div',
            { class: 'input-row' },
            lobbyInput,
            h('button', {
                type: 'button',
                class: 'button subtle small',
                text: 'Auto',
                title: 'Use the automatic tag',
                onclick: () => setConfig({ lobbyName: '' }, { syncInputs: true }),
            })
        ),
        h('span', { class: 'field-hint', text: 'Follows "[Mod] NuttyL Raptors" in the lobby name. Leave empty for the automatic tag.' })
    );
}

function generalSection() {
    return card(
        'General settings',
        selectField('gameMap', 'Map', Object.keys(MAPS)),
        selectField(
            'start',
            'Start',
            Object.keys(START_OPTIONS),
            'Starting conditions. "No rush" gives a 12-minute grace period before waves start.'
        ),
        lobbyNameField()
    );
}

function difficultySection() {
    return card(
        'Difficulty',
        numberField('queenCount', 'Queen count', 'Number of raptor queens (1–100)'),
        h(
            'div',
            { class: 'fields-2' },
            numberField('queenHpMult', 'Queen HP multiplier', 'Health of raptor queens (0.1–10)'),
            numberField('raptorHpMult', 'Raptor HP multiplier', 'Health of regular raptors (0.1–10)')
        )
    );
}

// Waves: one row per file, with its anger windows drawn on a timeline

const waveRows = [];
let waveCount;
let queenLegend;

function scheduleContext() {
    return {
        queenTimeMult: START_OPTIONS[config.start].queenTimeMult,
        queenCount: config.queenCount,
        queenHpMult: config.queenHpMult,
    };
}

const percent = (anger) => `${(Math.min(Math.max(anger, 0), TIMELINE_MAX) / TIMELINE_MAX) * 100}%`;

function wavesSection() {
    const setWaves = (ids) => setConfig({ waves: ids }, { syncInputs: true });
    waveCount = h('span', { class: 'wave-count' });
    queenLegend = h('span', { class: 'field-hint' });

    for (const wave of WAVES) {
        const input = h('input', {
            type: 'checkbox',
            onchange: () => {
                const selected = new Set(config.waves);
                if (input.checked) selected.add(wave.id);
                else selected.delete(wave.id);
                setConfig({ waves: WAVES.map((w) => w.id).filter((id) => selected.has(id)) });
            },
        });
        const track = h('div', { class: 'track', 'aria-hidden': 'true' });
        const windows = h('span', { class: 'wave-windows' });
        const row = h(
            'div',
            { class: 'wave' },
            h(
                'label',
                { class: 'check wave-check' },
                input,
                h('span', { class: 'check-label', text: wave.name }),
                h('span', { class: 'check-description', text: wave.description })
            ),
            track,
            windows
        );
        syncers.push(() => {
            input.checked = config.waves.includes(wave.id);
        });
        input.checked = config.waves.includes(wave.id);
        waveRows.push({ wave, row, track, windows });
    }

    return h(
        'section',
        { class: 'card' },
        h(
            'div',
            { class: 'card-header' },
            h('div', {}, h('h2', { text: 'Extra Waves' }), waveCount),
            h(
                'div',
                { class: 'wave-tools' },
                h('button', { type: 'button', class: 'button subtle small', text: 'Mini Bosses', title: 'The five waves of the original Mini Bosses tweak', onclick: () => setWaves([...MINI_BOSSES_WAVES]) }),
                h('button', { type: 'button', class: 'button subtle small', text: 'All', onclick: () => setWaves(WAVES.map((w) => w.id)) }),
                h('button', { type: 'button', class: 'button subtle small', text: 'None', onclick: () => setWaves([]) })
            )
        ),
        h(
            'p',
            { class: 'note' },
            'Each wave spawns only while raptor anger is inside its window. Windows follow your start and queen settings; a fading bar keeps going for the rest of the game.'
        ),
        h(
            'div',
            { class: 'wave-axis', 'aria-hidden': 'true' },
            queenLegend,
            h(
                'div',
                { class: 'axis' },
                TIMELINE_TICKS.map((tick) => h('span', { style: `left:${percent(tick)}`, text: String(tick) }))
            )
        ),
        h('div', { class: 'wave-list' }, waveRows.map((r) => r.row))
    );
}

function refreshWaves() {
    const ctx = scheduleContext();
    const queenAt = Math.round(ctx.queenTimeMult * 100);
    waveCount.textContent = `${config.waves.length} of ${WAVES.length} selected`;
    queenLegend.textContent = `Anger · queens arrive at ${queenAt}`;

    for (const { wave, row, track, windows } of waveRows) {
        row.classList.toggle('off', !config.waves.includes(wave.id));
        const resolved = wave.windows.map((w) => resolveWindow(w, ctx));
        track.replaceChildren(
            ...resolved.map((w) => {
                const open = w.to === null || w.to > TIMELINE_MAX;
                const from = Math.min(w.from, TIMELINE_MAX - 4);
                const to = open ? TIMELINE_MAX : w.to;
                return h('span', {
                    class: open ? 'segment open' : 'segment',
                    style: `left:${percent(from)};width:calc(${percent(to)} - ${percent(from)})`,
                    title: `${w.label ? `${w.label}: ` : ''}${formatWindow(w)}`,
                });
            }),
            h('span', { class: 'queen-line', style: `left:${percent(queenAt)}` })
        );
        windows.textContent = resolved
            .map((w) => `${w.label ? `${w.label} ` : ''}${formatWindow(w)}`)
            .join(' · ');
    }
}

function economySection() {
    return card(
        'Economy & Production',
        h('p', { class: 'note', text: 'T3 fusion reactors and T3 energy converters are added to the game.' }),
        h(
            'div',
            { class: 'fields-2' },
            numberField('incomeMult', 'Resource income multiplier', 'Energy and metal production (0.1–10)'),
            numberField('buildPowerMult', 'Build power multiplier', 'Build power (0.1–10); matching the income multiplier keeps it balanced')
        ),
        h(
            'div',
            { class: 'fields-2' },
            numberField('buildDistMult', 'Build distance multiplier', 'How far you can build, compared with vanilla (0.5–10)'),
            numberField('t3AideCap', 'T3 aide cap', 'Ground and air T3 aides per player (1–100)')
        ),
        choiceCheckbox('extraEco', ECO_EXTRAS, 't4'),
        choiceCheckbox('extraEco', ECO_EXTRAS, 'upgradable'),
        checkbox('isCrossFactionT2')
    );
}

const MILITARY_DESCRIPTIONS = {
    None: 'Factories and commanders offer no combat units.',
    T3: 'Only T3 combat units are buildable.',
    'T2-T3': 'T2 and T3 combat units are buildable.',
    'T1-T3': 'Every combat unit is buildable.',
};

function militarySection() {
    return card(
        'Military',
        segmentedField(
            'enabledMilitaryTiers',
            'Buildable military units',
            Object.keys(MILITARY_TIERS),
            (value) => `${MILITARY_DESCRIPTIONS[value]} Builders, transports and satellites are always available.`
        ),
        checkbox('isDefencesT4'),
        checkbox('isRFLRPCRebalance'),
        checkbox('isRFLRPCT4'),
        choiceCheckbox('unitLauncher', UNIT_LAUNCHERS, 'v1'),
        choiceCheckbox('unitLauncher', UNIT_LAUNCHERS, 'v2'),
        checkbox('isTumbleweedLauncher')
    );
}

function extrasSection() {
    return card('Extras', checkbox('isMegaNuke'), checkbox('isT3GeoWalls'));
}

const EFFECTS_DESCRIPTIONS = {
    Off: 'Every effect as in the base game.',
    Light: 'Lighter effects on the custom T4 units; harmless raptor death blasts shrink to a point.',
    Medium: 'Light, plus lighter effects on raptors, with smaller impacts.',
    Heavy: 'Lighter effects on every unit, without tracks or building decals.',
};

function performanceSection() {
    return card(
        'Performance',
        segmentedField(
            'effectsReduction',
            'Effects reduction',
            Object.keys(EFFECTS_REDUCTION),
            (value) => `${EFFECTS_DESCRIPTIONS[value]} Combat stays the same.`
        ),
        checkbox('isReducedDeathEffects')
    );
}

// ── Commands panel ───────────────────────────────────────

const panel = {};

function meter(label) {
    const count = h('span');
    const fill = h('div', { class: 'meter-fill' });
    return {
        el: h('div', { class: 'meter' }, h('div', { class: 'meter-head' }, h('span', { text: label }), count), h('div', { class: 'meter-bar' }, fill)),
        set(used, total) {
            count.textContent = `${used} / ${total}`;
            const ratio = total ? used / total : 1;
            fill.style.width = `${Math.min(100, ratio * 100)}%`;
            fill.className = `meter-fill${used >= total ? ' full' : ratio >= 0.8 ? ' high' : ''}`;
        },
    };
}

function buildCommandsPanel(root) {
    panel.status = h('div', { class: 'status', role: 'status' });
    panel.defs = meter('Tweakdefs slots');
    panel.units = meter('Tweakunits slots');
    panel.copyArea = h('div', { class: 'copy-area' });
    panel.copyNote = h('span', { class: 'field-hint', 'aria-live': 'polite' });
    panel.alert = h('div', { hidden: true });
    panel.output = h('textarea', { class: 'output', readonly: true, rows: '12', spellcheck: 'false', 'aria-label': 'Generated commands' });
    panel.slotList = h('ol');
    panel.slots = h('details', { class: 'slots' }, h('summary', { text: 'What is in each slot' }), panel.slotList);
    root.append(
        h('h2', { id: 'commands-title', text: 'Commands' }),
        panel.status,
        h('div', { class: 'meters' }, panel.defs.el, panel.units.el),
        h('div', { class: 'stack' }, panel.copyArea, panel.copyNote, panel.alert),
        panel.output,
        panel.slots
    );
}

function showAlert(title, message, action) {
    panel.alert.className = 'alert';
    panel.alert.hidden = false;
    panel.alert.replaceChildren(h('strong', { text: title }), message, action ?? '');
}

const PASTE_HINT = 'Paste them into the chat of a lobby you host.';
/** The pastes the copy buttons were built for */
let shownPastes = null;
let copyTimer;
let countdownTimer;

/** Copies text, or selects it in the command box when the clipboard is blocked */
async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        panel.output.value = text;
        panel.output.focus();
        panel.output.select();
        panel.copyNote.textContent =
            "Couldn't copy automatically. It is selected in the box below: press Ctrl+C (⌘C on a Mac).";
        return false;
    }
}

/** "The lobby sends it in steps over about 28 seconds" for pastes it paces */
function sendTimeNote(seconds) {
    return seconds > 0
        ? ` The lobby sends it in steps over about ${seconds} seconds; let it finish before pasting anything else.`
        : '';
}

function singleCopyButton(paste) {
    const hint = paste ? `${PASTE_HINT}${sendTimeNote(paste.sendSeconds)}` : PASTE_HINT;
    const button = h('button', {
        type: 'button',
        class: 'button block',
        text: 'Copy commands',
        disabled: !paste,
    });
    button.addEventListener('click', async () => {
        if (!(await copyText(paste.text))) return;
        button.textContent = 'Copied!';
        button.classList.add('copied');
        panel.copyNote.textContent = `Copied. ${hint}`;
        clearTimeout(copyTimer);
        copyTimer = setTimeout(() => {
            button.textContent = 'Copy commands';
            button.classList.remove('copied');
            panel.copyNote.textContent = hint;
        }, 2000);
    });
    panel.copyNote.textContent = hint;
    return button;
}

/**
 * One copy button when everything fits the lobby's flood limit in one
 * paste; otherwise one per part, each unlocking once the part before it
 * has been copied and its wait has passed.
 */
function renderCopyButtons(pastes) {
    const same =
        shownPastes &&
        pastes &&
        shownPastes.length === pastes.length &&
        shownPastes.every((p, i) => p.text === pastes[i].text);
    if (same) return;
    shownPastes = pastes;
    clearTimeout(copyTimer);
    clearInterval(countdownTimer);

    if (!pastes || pastes.length <= 1) {
        panel.copyArea.className = 'copy-area';
        panel.copyArea.replaceChildren(singleCopyButton(pastes?.[0]));
        return;
    }

    const total = pastes.length;
    const copiedAt = new Array(total).fill(null);
    const buttons = pastes.map((paste, i) => {
        const button = h('button', { type: 'button', class: 'button part' });
        button.addEventListener('click', async () => {
            if (!(await copyText(paste.text))) return;
            copiedAt[i] = Date.now();
            update();
            panel.copyNote.textContent =
                i + 1 < total
                    ? `Part ${i + 1} copied. Paste it into the lobby chat now; part ${i + 2} unlocks when it is safe to send.${sendTimeNote(paste.sendSeconds)}`
                    : `Part ${i + 1}, the last, copied. Paste it into the lobby chat now.${sendTimeNote(paste.sendSeconds)}`;
        });
        return button;
    });

    // Seconds until part i may be copied, or null while the part before it isn't copied
    const secondsLeft = (i) => {
        if (i === 0) return 0;
        if (copiedAt[i - 1] === null) return null;
        return Math.max(0, Math.ceil(pastes[i].waitSeconds - (Date.now() - copiedAt[i - 1]) / 1000));
    };
    const update = () => {
        let waiting = false;
        let next = -1;
        buttons.forEach((button, i) => {
            const left = secondsLeft(i);
            const ready = left === 0;
            button.disabled = !ready;
            if (copiedAt[i] !== null) {
                button.textContent = `Part ${i + 1} copied ✓`;
            } else if (left === null) {
                button.textContent = `Part ${i + 1} of ${total}`;
            } else if (left > 0) {
                button.textContent = `Part ${i + 1} in ${left} s`;
                waiting = true;
            } else {
                button.textContent = `Copy part ${i + 1} of ${total}`;
            }
            button.classList.toggle('copied', copiedAt[i] !== null);
            if (next === -1 && ready && copiedAt[i] === null) next = i;
        });
        buttons.forEach((button, i) => button.classList.toggle('next', i === next));
        clearInterval(countdownTimer);
        if (waiting) countdownTimer = setInterval(update, 500);
    };
    update();
    panel.copyArea.className = 'copy-area parts';
    panel.copyArea.replaceChildren(...buttons);
    panel.copyNote.textContent = `Sending all of it at once would go over the lobby's flood limit, which disconnects you, so the commands come in ${total} parts. Paste each part as soon as you copy it; the next one unlocks when it is safe to send.`;
}

const shortName = (ref) => ref.replace(/^lua\//, '').replace(/\.lua(\{.*\})?$/, '$1');

function refreshCommands() {
    panel.alert.hidden = true;

    if (loadState.status === 'loading') {
        panel.status.textContent = `Loading Lua from ${ref}…`;
        renderCopyButtons(null);
        panel.output.value = '';
        return;
    }
    if (loadState.status === 'error') {
        panel.status.textContent = '';
        renderCopyButtons(null);
        panel.output.value = '';
        showAlert(
            "Couldn't load the Lua files",
            h('span', {}, `From the ${ref} branch: ${loadState.failed.join(', ')}. `),
            h('button', { type: 'button', class: 'button subtle small', text: 'Try again', onclick: loadLua })
        );
        return;
    }

    panel.status.replaceChildren(
        h('span', {}, `Lua from `, h('a', { href: `https://github.com/${REPOSITORY}/tree/${encodePath(ref)}/lua`, text: `${ref}` }), ` · ${luaFiles.size} files`)
    );
    try {
        const result = generateCommands(config, luaFiles, activePreset()?.name);
        panel.output.value = result.text;
        renderCopyButtons(result.pastes);
        panel.defs.set(result.slotUsage.tweakdefs.used, result.slotUsage.tweakdefs.total);
        panel.units.set(result.slotUsage.tweakunits.used, result.slotUsage.tweakunits.total);
        panel.slotList.replaceChildren(
            ...result.commands
                .filter((c) => c.slot)
                .map((c) =>
                    h('li', {}, h('code', { text: c.slot.name }), ` · ${c.command.length.toLocaleString()} chars · ${c.slot.sources.map(shortName).join(', ')}`)
                )
        );
    } catch (error) {
        panel.output.value = '';
        renderCopyButtons(null);
        showAlert("Couldn't generate the commands", error.message);
    }
}

// ── Refresh and start-up ─────────────────────────────────

let refreshQueued = false;

function refresh() {
    refreshPresets();
    refreshWaves();
    lobbyInput.placeholder = getDefaultLobbyNameTag(config, activePreset()?.name);
    // Generating is quick, but typing can fire many events in one frame
    if (refreshQueued) return;
    refreshQueued = true;
    requestAnimationFrame(() => {
        refreshQueued = false;
        refreshCommands();
    });
}

async function loadLua() {
    loadState = { status: 'loading' };
    refreshCommands();
    const results = await Promise.all(
        allLuaPaths().map(async (path) => {
            try {
                const response = await fetch(RAW_BASE + encodePath(path), { cache: 'no-cache' });
                if (!response.ok) return { path, error: `${path} (HTTP ${response.status})` };
                return { path, text: await response.text() };
            } catch {
                return { path, error: `${path} (network error)` };
            }
        })
    );
    const failed = results.filter((r) => r.error).map((r) => r.error);
    if (failed.length > 0) {
        luaFiles = null;
        loadState = { status: 'error', failed };
    } else {
        luaFiles = new Map(results.map((r) => [r.path, r.text]));
        loadState = { status: 'ready' };
    }
    refreshCommands();
}

function start() {
    const sections = document.getElementById('sections');
    sections.append(
        presetsSection(),
        h('div', { class: 'grid-2' }, generalSection(), difficultySection()),
        wavesSection(),
        h('div', { class: 'grid-2' }, economySection(), militarySection()),
        h('div', { class: 'grid-2' }, extrasSection(), performanceSection())
    );
    buildCommandsPanel(document.getElementById('commands'));
    document.getElementById('reset').addEventListener('click', () =>
        setConfig(structuredClone(DEFAULT_CONFIGURATION), { syncInputs: true })
    );
    const sourceLink = document.getElementById('source-link');
    sourceLink.href = `https://github.com/${REPOSITORY}/tree/${encodePath(ref)}`;
    refresh();
    loadLua();
}

start();
