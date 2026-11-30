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
import {
    addWavesOnBefore,
    checkPresetSettings,
    cleanPresetName,
    describePreset,
    fullPresetSettings,
    MAX_PRESET_NAME,
    MAX_USER_PRESETS,
    matchesPreset,
    parsePresetFile,
    presetFile,
    presetSettings,
    sanitizeConfiguration,
    STORAGE_FORMAT,
} from './presets.js';
import { formatWindow, resolveWindow } from './schedule.js';
import { readShareCode, shareCodeFromHash, shareLink } from './share.js';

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

const PRESETS_KEY = 'nuttyl-configurator-presets';
const SELECTION_KEY = 'nuttyl-configurator-selection';

// Browser storage can be blocked; the page then works for the visit only
function readStorage(key) {
    try {
        return JSON.parse(localStorage.getItem(key));
    } catch {
        return null;
    }
}

function writeStorage(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch {
        return false;
    }
}

// Settings stored before a wave in WAVES_ON_BEFORE existed get it switched
// on, once: the stored format number says which waves they already know
const FORMAT_KEY = 'nuttyl-configurator-format';
{
    const format = Number(readStorage(FORMAT_KEY)) || 1;
    if (format < STORAGE_FORMAT) {
        const withWaves = (settings) =>
            settings && typeof settings === 'object' && Array.isArray(settings.waves)
                ? { ...settings, waves: addWavesOnBefore(settings.waves, 'storage', format) }
                : settings;
        const stored = readStorage(STORAGE_KEY);
        if (stored) writeStorage(STORAGE_KEY, withWaves(stored));
        const presets = readStorage(PRESETS_KEY);
        if (Array.isArray(presets)) {
            writeStorage(
                PRESETS_KEY,
                presets.map((preset) => (preset ? { ...preset, configuration: withWaves(preset.configuration) } : preset))
            );
        }
        const selection = readStorage(SELECTION_KEY);
        if (selection?.lastCustom) writeStorage(SELECTION_KEY, { ...selection, lastCustom: withWaves(selection.lastCustom) });
        writeStorage(FORMAT_KEY, STORAGE_FORMAT);
    }
}

let config = sanitizeConfiguration(readStorage(STORAGE_KEY));
let luaFiles = null;
let loadState = { status: 'loading' };
/** Functions that copy config values back into the inputs */
const syncers = [];

function saveConfiguration() {
    writeStorage(STORAGE_KEY, config);
}

/** Your presets: { id, name, configuration } with every preset setting */
/** Notes on saved presets that had to change for this version of the page */
const savedPresetNotes = [];

function loadUserPresets() {
    const saved = readStorage(PRESETS_KEY);
    if (!Array.isArray(saved)) return [];
    return saved.slice(0, MAX_USER_PRESETS).flatMap((preset) => {
        const name = cleanPresetName(preset?.name);
        if (!name || typeof preset.id !== 'string' || !preset.configuration) return [];
        const { settings, notes } = checkPresetSettings(preset.configuration);
        savedPresetNotes.push(...notes.map((note) => `"${name}": ${note}`));
        return [{ id: preset.id, name, configuration: settings }];
    });
}

let userPresets = loadUserPresets();
if (savedPresetNotes.length > 0) writeStorage(PRESETS_KEY, userPresets);

function saveUserPresets() {
    return writeStorage(PRESETS_KEY, userPresets);
}

// The preset picked last, and your own settings from before you picked it
const savedSelection = readStorage(SELECTION_KEY) ?? {};
let selectedPresetId = typeof savedSelection.presetId === 'string' ? savedSelection.presetId : null;
let lastCustom =
    savedSelection.lastCustom && typeof savedSelection.lastCustom === 'object'
        ? presetSettings(sanitizeConfiguration(savedSelection.lastCustom))
        : null;

function saveSelection() {
    writeStorage(SELECTION_KEY, { presetId: selectedPresetId, lastCustom });
}

const allPresets = () => [...PRESETS, ...userPresets];

/**
 * The preset the settings match: the one picked last while it still
 * matches, otherwise the first that does. None means Custom.
 */
function activePreset() {
    const presets = allPresets();
    const picked = presets.find((preset) => preset.id === selectedPresetId);
    if (picked && matchesPreset(config, picked)) return picked;
    return presets.find((preset) => matchesPreset(config, preset)) ?? null;
}

/** Remembers your own settings before switching away from them */
function rememberCustom() {
    if (!activePreset()) lastCustom = presetSettings(config);
}

function applyPreset(preset) {
    rememberCustom();
    selectedPresetId = preset.id;
    saveSelection();
    setConfig(fullPresetSettings(preset), { syncInputs: true });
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

const presetUi = {};

function presetCard(preset, description, onclick) {
    return h(
        'button',
        { type: 'button', class: 'preset', 'data-preset': preset.id, 'aria-pressed': 'false', onclick },
        h('span', { class: 'preset-name' }, h('span', { text: preset.name }), h('span', { class: 'preset-state' })),
        h('span', { class: 'preset-description', text: description })
    );
}

function setPresetStatus(message, isError = false, { notes = [], link = null } = {}) {
    presetUi.status.replaceChildren(message);
    presetUi.status.className = isError ? 'preset-status error' : 'preset-status';
    if (notes.length > 0) {
        presetUi.status.append(h('ul', { class: 'preset-notes' }, notes.map((note) => h('li', { text: note }))));
    }
    if (link) {
        const input = h('input', { type: 'text', readonly: true, value: link, class: 'share-input', 'aria-label': 'Share link' });
        presetUi.status.append(input);
        input.focus();
        input.select();
    }
}

/** Copies a link that opens these settings as a shared preset */
async function copyShareLink(name, settings, button) {
    const link = shareLink(name, settings);
    try {
        await navigator.clipboard.writeText(link);
    } catch {
        setPresetStatus("Couldn't copy automatically. Copy this link (it is selected):", true, { link });
        return;
    }
    const label = button.textContent;
    button.textContent = 'Link copied ✓';
    setTimeout(() => {
        button.textContent = label;
    }, 2000);
    setPresetStatus(`Copied a link to "${name}". Anyone who opens it can use it or save it as their own preset.`);
}

function downloadFile(filename, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = h('a', { href: url, download: filename });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'preset';

/** A name that isn't taken: "Name", then "Name (2)", "Name (3)"... */
function freeName(name) {
    const taken = new Set(allPresets().map((p) => p.name.toLowerCase()).concat('custom'));
    if (!taken.has(name.toLowerCase())) return name;
    for (let i = 2; ; i++) {
        const suffix = ` (${i})`;
        const candidate = name.slice(0, MAX_PRESET_NAME - suffix.length) + suffix;
        if (!taken.has(candidate.toLowerCase())) return candidate;
    }
}

const newPresetId = () => `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function savePreset() {
    const name = cleanPresetName(presetUi.nameInput.value);
    if (!name) {
        setPresetStatus('Give the preset a name.', true);
        return;
    }
    const lower = name.toLowerCase();
    if (lower === 'custom' || PRESETS.some((p) => p.name.toLowerCase() === lower)) {
        setPresetStatus(`"${name}" is a built-in preset; pick another name.`, true);
        return;
    }
    const existing = userPresets.find((p) => p.name.toLowerCase() === lower);
    if (!existing && userPresets.length >= MAX_USER_PRESETS) {
        setPresetStatus(`You have ${MAX_USER_PRESETS} presets; delete one first.`, true);
        return;
    }
    const configuration = presetSettings(config);
    if (existing) {
        existing.configuration = configuration;
        selectedPresetId = existing.id;
    } else {
        const preset = { id: newPresetId(), name, configuration };
        userPresets.push(preset);
        selectedPresetId = preset.id;
    }
    const stored = saveUserPresets();
    saveSelection();
    toggleSaveForm(false);
    renderUserPresets();
    refresh();
    setPresetStatus(
        stored
            ? `${existing ? 'Updated' : 'Saved'} "${existing ? existing.name : name}".`
            : `Saved "${name}" for this visit only: your browser blocks storage. Export it to keep it.`,
        !stored
    );
}

function toggleSaveForm(show) {
    presetUi.saveForm.hidden = !show;
    if (show) {
        presetUi.nameInput.value = '';
        presetUi.nameInput.focus();
        setPresetStatus('');
    }
}

function deletePreset(preset) {
    userPresets = userPresets.filter((p) => p !== preset);
    if (selectedPresetId === preset.id) selectedPresetId = null;
    saveUserPresets();
    saveSelection();
    renderUserPresets();
    refresh();
    setPresetStatus(`Deleted "${preset.name}".`);
}

async function importPresets(file) {
    presetUi.fileInput.value = '';
    if (!file) return;
    if (file.size > 256 * 1024) {
        setPresetStatus("That file is too big to be a preset file.", true);
        return;
    }
    let imported;
    try {
        imported = parsePresetFile(await file.text());
    } catch (error) {
        setPresetStatus(error.message, true);
        return;
    }
    const room = MAX_USER_PRESETS - userPresets.length;
    const added = imported.slice(0, Math.max(0, room)).map((preset) => ({
        id: newPresetId(),
        name: freeName(preset.name),
        configuration: preset.configuration,
    }));
    userPresets.push(...added);
    const stored = saveUserPresets();
    renderUserPresets();
    refresh();
    const skipped = imported.length - added.length;
    const count = (n) => `${n} preset${n === 1 ? '' : 's'}`;
    const notes = imported
        .slice(0, added.length)
        .flatMap((preset, i) => preset.notes.map((note) => `"${added[i].name}": ${note}`));
    setPresetStatus(
        [
            added.length > 0 ? `Imported ${count(added.length)}.` : '',
            skipped > 0 ? `${count(skipped)} didn't fit: you can keep ${MAX_USER_PRESETS}.` : '',
            !stored && added.length > 0 ? 'Your browser blocks storage, so they last for this visit only.' : '',
            notes.length > 0 ? 'Some settings had to change:' : '',
        ]
            .filter(Boolean)
            .join(' '),
        added.length === 0 || !stored,
        { notes }
    );
}

/** Your presets, each with Export, Copy link and Delete */
function renderUserPresets() {
    presetUi.userButtons = [];
    presetUi.userList.replaceChildren(
        ...userPresets.map((preset) => {
            const button = presetCard(preset, describePreset(preset.configuration), () => applyPreset(preset));
            presetUi.userButtons.push({ preset, button });
            const remove = h('button', { type: 'button', class: 'link-button', text: 'Delete' });
            let confirmTimer;
            remove.addEventListener('click', () => {
                if (remove.dataset.confirm) {
                    clearTimeout(confirmTimer);
                    deletePreset(preset);
                    return;
                }
                remove.dataset.confirm = 'yes';
                remove.textContent = 'Click again to delete';
                remove.classList.add('danger');
                confirmTimer = setTimeout(() => {
                    delete remove.dataset.confirm;
                    remove.textContent = 'Delete';
                    remove.classList.remove('danger');
                }, 4000);
            });
            return h(
                'div',
                { class: 'user-preset' },
                button,
                h(
                    'div',
                    { class: 'preset-actions' },
                    h('button', {
                        type: 'button',
                        class: 'link-button',
                        text: 'Export',
                        onclick: () => downloadFile(`nuttyl-preset-${slug(preset.name)}.json`, presetFile([preset])),
                    }),
                    h('button', {
                        type: 'button',
                        class: 'link-button',
                        text: 'Copy link',
                        onclick: (event) => copyShareLink(preset.name, preset.configuration, event.currentTarget),
                    }),
                    remove
                )
            );
        })
    );
    presetUi.userSection.hidden = userPresets.length === 0;
    presetUi.exportAll.disabled = userPresets.length === 0;
}

function presetsSection() {
    presetUi.builtInButtons = PRESETS.map((preset) => ({
        preset,
        button: presetCard(preset, preset.description, () => applyPreset(preset)),
    }));
    presetUi.custom = presetCard({ id: 'custom', name: 'Custom' }, '', () => {
        if (activePreset() && lastCustom) {
            selectedPresetId = null;
            saveSelection();
            setConfig(structuredClone(lastCustom), { syncInputs: true });
        }
    });
    presetUi.custom.classList.add('preset-custom');

    presetUi.status = h('p', { class: 'preset-status', 'aria-live': 'polite' });
    presetUi.nameInput = h('input', {
        type: 'text',
        maxlength: String(MAX_PRESET_NAME),
        placeholder: 'Preset name',
        'aria-label': 'Preset name',
        autocomplete: 'off',
    });
    presetUi.nameInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') savePreset();
        if (event.key === 'Escape') toggleSaveForm(false);
    });
    presetUi.saveForm = h(
        'div',
        { class: 'save-form', hidden: true },
        presetUi.nameInput,
        h('button', { type: 'button', class: 'button small', text: 'Save', onclick: savePreset }),
        h('button', { type: 'button', class: 'button subtle small', text: 'Cancel', onclick: () => toggleSaveForm(false) })
    );
    presetUi.fileInput = h('input', {
        type: 'file',
        accept: '.json,application/json',
        class: 'visually-hidden',
        tabindex: '-1',
        'aria-hidden': 'true',
        onchange: () => importPresets(presetUi.fileInput.files[0]),
    });
    presetUi.exportAll = h('button', {
        type: 'button',
        class: 'button subtle small',
        text: 'Export all',
        title: 'Download your presets as a file',
        onclick: () => downloadFile('nuttyl-presets.json', presetFile(userPresets)),
    });
    presetUi.userList = h('div', { class: 'presets' });
    presetUi.userSection = h('div', { class: 'stack' }, h('h3', { class: 'presets-subtitle', text: 'Your presets' }), presetUi.userList);
    renderUserPresets();

    return h(
        'section',
        { class: 'card' },
        h(
            'div',
            { class: 'card-header' },
            h('h2', { text: 'Presets' }),
            h(
                'div',
                { class: 'preset-tools' },
                h('button', {
                    type: 'button',
                    class: 'button subtle small',
                    text: 'Save as preset',
                    title: 'Save the current settings as your own preset',
                    onclick: () => toggleSaveForm(presetUi.saveForm.hidden),
                }),
                h('button', {
                    type: 'button',
                    class: 'button subtle small',
                    text: 'Copy link',
                    title: 'Copy a link that opens the current settings',
                    onclick: (event) =>
                        copyShareLink(activePreset()?.name ?? 'Shared settings', presetSettings(config), event.currentTarget),
                }),
                h('button', {
                    type: 'button',
                    class: 'button subtle small',
                    text: 'Import',
                    title: 'Add presets from a file',
                    onclick: () => presetUi.fileInput.click(),
                }),
                presetUi.exportAll,
                presetUi.fileInput
            )
        ),
        h(
            'div',
            { class: 'stack' },
            presetUi.saveForm,
            h('div', { class: 'presets' }, presetUi.builtInButtons.map((b) => b.button), presetUi.custom),
            presetUi.userSection,
            presetUi.status
        )
    );
}

// ── Shared preset links ──────────────────────────────────

/** Shows what a "#p=..." link holds, and lets you use it, save it or dismiss it */
function showSharedPreset(code) {
    presetUi.shareBanner?.remove();
    let banner = null;
    const close = () => {
        banner?.remove();
        presetUi.shareBanner = null;
    };
    const show = (element) => {
        banner = element;
        presetUi.shareBanner = element;
        document.getElementById('sections').prepend(element);
    };
    let shared;
    try {
        shared = readShareCode(code);
    } catch (error) {
        show(
            h(
                'section',
                { class: 'card share-banner error', 'aria-label': 'Shared preset' },
                h('h2', { text: "Couldn't open the shared preset" }),
                h('p', { class: 'note', text: error.message }),
                h('div', { class: 'preset-tools' }, h('button', { type: 'button', class: 'button subtle small', text: 'Dismiss', onclick: close }))
            )
        );
        return;
    }
    const { name, settings, notes } = shared;
    const match = allPresets().find((preset) => matchesPreset({ ...config, ...settings }, preset));
    const use = () => {
        rememberCustom();
        selectedPresetId = null;
        saveSelection();
        close();
        setConfig(structuredClone(settings), { syncInputs: true });
        setPresetStatus(`Using the shared preset "${name}".`);
    };
    const save = () => {
        if (userPresets.length >= MAX_USER_PRESETS) {
            setPresetStatus(`You have ${MAX_USER_PRESETS} presets; delete one first.`, true);
            return;
        }
        rememberCustom();
        const preset = { id: newPresetId(), name: freeName(name), configuration: structuredClone(settings) };
        userPresets.push(preset);
        const stored = saveUserPresets();
        selectedPresetId = preset.id;
        saveSelection();
        renderUserPresets();
        close();
        setConfig(structuredClone(settings), { syncInputs: true });
        setPresetStatus(
            stored
                ? `Saved "${preset.name}" to your presets.`
                : `Saved "${preset.name}" for this visit only: your browser blocks storage. Export it to keep it.`,
            !stored
        );
    };
    show(h(
        'section',
        { class: 'card share-banner', 'aria-label': 'Shared preset' },
        h('h2', { text: `Shared preset "${name}"` }),
        h('p', { class: 'note', text: describePreset(settings) }),
        match && h('p', { class: 'note', text: `These are the same settings as your "${match.name}" preset.` }),
        notes.length > 0 &&
            h(
                'div',
                { class: 'note' },
                'Some settings in this link had to change for this version of the configurator:',
                h('ul', { class: 'preset-notes' }, notes.map((note) => h('li', { text: note })))
            ),
        h(
            'div',
            { class: 'preset-tools' },
            h('button', { type: 'button', class: 'button small', text: 'Use it', onclick: use }),
            h('button', { type: 'button', class: 'button subtle small', text: 'Save and use', onclick: save }),
            h('button', { type: 'button', class: 'button subtle small', text: 'Dismiss', onclick: close })
        )
    ));
    banner.scrollIntoView({ block: 'nearest' });
}

/** Opens a shared preset in the address, then takes it out of the address */
function openSharedPresetFromAddress() {
    const code = shareCodeFromHash(location.hash);
    if (code === null) return;
    history.replaceState(null, '', location.pathname + location.search);
    showSharedPreset(code);
}

function refreshPresets() {
    const active = activePreset();
    const mark = (button, isActive) => {
        button.setAttribute('aria-pressed', String(isActive));
        button.querySelector('.preset-state').textContent = isActive ? 'Selected' : '';
    };
    for (const { preset, button } of [...presetUi.builtInButtons, ...presetUi.userButtons]) {
        mark(button, preset === active);
    }
    mark(presetUi.custom, !active);
    presetUi.custom.disabled = Boolean(active) && !lastCustom;
    presetUi.custom.querySelector('.preset-description').textContent = !active
        ? 'Your own settings, not matching any preset'
        : lastCustom
          ? 'Back to your own settings from before'
          : 'Change any setting to make your own';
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
        checkbox('isCorComXp'),
        checkbox('isLegComXp'),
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

// ── Colour theme ─────────────────────────────────────────
// Auto follows the system setting; Light and Dark override it. The choice is
// kept in this browser only, and index.html applies it before the page draws.

const THEME_KEY = 'nuttyl-configurator-theme';

function applyTheme(theme) {
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
}

function setUpThemeSwitch() {
    let theme = 'auto';
    try {
        const saved = localStorage.getItem(THEME_KEY);
        if (saved === 'light' || saved === 'dark') theme = saved;
    } catch {
        // Storage blocked: the switch still works for this visit
    }
    applyTheme(theme);
    for (const input of document.querySelectorAll('input[name="theme"]')) {
        input.checked = input.value === theme;
        input.addEventListener('change', () => {
            applyTheme(input.value);
            try {
                if (input.value === 'auto') localStorage.removeItem(THEME_KEY);
                else localStorage.setItem(THEME_KEY, input.value);
            } catch {
                // Not saved; it still applies until the page is closed
            }
        });
    }
}

function start() {
    setUpThemeSwitch();
    const sections = document.getElementById('sections');
    sections.append(
        presetsSection(),
        h('div', { class: 'grid-2' }, generalSection(), difficultySection()),
        wavesSection(),
        h('div', { class: 'grid-2' }, economySection(), militarySection()),
        h('div', { class: 'grid-2' }, extrasSection(), performanceSection())
    );
    buildCommandsPanel(document.getElementById('commands'));
    document.getElementById('reset').addEventListener('click', () => {
        rememberCustom();
        selectedPresetId = null;
        saveSelection();
        setConfig(structuredClone(DEFAULT_CONFIGURATION), { syncInputs: true });
    });
    const sourceLink = document.getElementById('source-link');
    sourceLink.href = `https://github.com/${REPOSITORY}/tree/${encodePath(ref)}`;
    refresh();
    if (savedPresetNotes.length > 0) {
        setPresetStatus('Your saved presets were updated for this version of the configurator:', false, {
            notes: savedPresetNotes,
        });
    }
    openSharedPresetFromAddress();
    window.addEventListener('hashchange', openSharedPresetFromAddress);
    loadLua();
}

start();
