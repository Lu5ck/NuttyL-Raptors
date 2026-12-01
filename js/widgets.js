// The widgets page: links to useful widgets in their authors' repositories,
// and a patch tool for widgets whose authors don't allow redistribution.

import { h } from './dom.js';
import { applyPatch, parsePatch, PatchError } from './patch.js';
import { setUpThemeSwitch } from './theme.js';

const GITHUB = 'https://github.com';
const RAW = 'https://raw.githubusercontent.com';

/**
 * Widgets linked straight to their repository. `folder` is the widget's
 * folder in the repository ('' for the top level), `file` its Lua file.
 */
export const WIDGETS = [
    {
        id: 'raptor-grid',
        name: '12-player Raptor grid',
        authors: 'Lu5ck and tetrisface',
        description:
            'Draws 12 equal build areas on Full Metal Plate as map lines your allies see too, so nobody argues over who builds where. One player running it is enough.',
        repo: 'tetrisface/community-widgets',
        folder: 'gui_metal_plate_12_player_raptor_line_grid_draw',
        file: 'gui_metal_plate_12_player_raptor_line_grid_draw.lua',
    },
    {
        id: 'layout-planner',
        name: 'Base Layout Planner',
        authors: 'Noryon',
        description:
            'Draw, save and load base layouts in game, rotate or mirror them, and render them onto the map.',
        repo: 'noryon/BARWidgets',
        folder: 'LayoutPlanner',
        file: 'LayoutPlanner.lua',
    },
    {
        id: 'raptor-panel',
        name: 'NuttyB Raptor Panel',
        authors: 'quantum and tetrisface, updated by Lu5ck',
        description:
            "Raptor and queen progress with game statistics, including each player's eco attraction. It replaces BAR's own raptor panel.",
        repo: 'Lu5ck/BAR-Widgets',
        folder: 'gui_raptor_panel_aggro',
        file: 'gui_raptor_panel_aggro.lua',
    },
    {
        id: 'build-orders',
        name: 'Build Orders',
        authors: 'Noryon',
        description:
            'Puts your constructors and nano turrets to work on the buildings you choose first, even when something is in the way. Read the instructions at the top of the file before use.',
        repo: 'noryon/BARWidgets',
        folder: 'BuildOrders',
        file: 'BuildOrders.lua',
    },
];

/**
 * Widgets that may only be shared as a link. The player downloads the
 * original, and the page applies the patch to it in the browser.
 * `infoName` is the name in the widget's GetInfo, to check the right file
 * was chosen.
 */
export const PATCHED_WIDGETS = [
    {
        id: 'reclaim-selected',
        name: 'Reclaim Selected',
        authors: 'manshanko, patched by Lu5ck',
        description:
            'Adds a button that has nearby nano turrets reclaim your selected units one at a time, without sending turrets after anything out of their range.',
        changes: 'The patch makes it work on current BAR and gives its command a label.',
        repo: 'manshanko/bar-widgets',
        folder: '',
        file: 'cmd_reclaim_selected.lua',
        infoName: 'Reclaim Selected',
        patchRepo: 'Lu5ck/BAR-Widgets',
        patchPath: 'cmd_reclaim_selected/cmd_reclaim_selected.patch',
    },
    {
        id: 'holo-place',
        name: 'Holo Place',
        authors: 'manshanko, changed by timuela and Lu5ck',
        description:
            'While it is on, a builder moves to its next queued building as soon as a nearby nano turret starts assisting the current one.',
        changes:
            "The patch adds timuela's options, Lu5ck's change from making a turret assist to moving on once one does, and a fix for current BAR.",
        repo: 'manshanko/bar-widgets',
        folder: '',
        file: 'cmd_holo_place.lua',
        infoName: 'Holo Place',
        patchRepo: 'Lu5ck/BAR-Widgets',
        patchPath: 'cmd_holo_place/cmd_holo_place.patch',
    },
];

export const folderUrl = (w) => (w.folder ? `${GITHUB}/${w.repo}/tree/main/${w.folder}` : `${GITHUB}/${w.repo}`);
export const patchFolderUrl = (w) => `${GITHUB}/${w.patchRepo}/tree/main/${w.patchPath.replace(/\/[^/]*$/, '')}`;
export const patchRawUrl = (w) => `${RAW}/${w.patchRepo}/main/${w.patchPath}`;

const MAX_WIDGET_BYTES = 1024 * 1024;

/** A link that opens in a new tab, so the page (and a chosen file) stays put */
const external = (href, text, className) =>
    h('a', { class: className, href, target: '_blank', rel: 'noopener noreferrer', text });

function widgetCard(w) {
    return h(
        'article',
        { class: 'card widget-card', id: `widget-${w.id}` },
        h('h3', { text: w.name }),
        h('p', { class: 'widget-authors', text: `By ${w.authors}` }),
        h('p', { text: w.description }),
        h('p', { class: 'widget-links' }, external(folderUrl(w), 'Open on GitHub', 'button subtle'))
    );
}

/** Reads the chosen file, applies the patch and offers the result */
function patchedCard(w) {
    let patchText = null;
    let savedUrl = null;
    const status = h('p', { class: 'patch-status', role: 'status', 'aria-live': 'polite' });
    const save = h('a', { class: 'button', hidden: true, download: w.file, text: `Save ${w.file}` });
    const input = h('input', { type: 'file', accept: '.lua,text/plain', id: `upload-${w.id}` });

    const show = (message, kind) => {
        status.textContent = message;
        status.dataset.kind = kind;
    };

    async function loadPatch() {
        if (patchText !== null) return patchText;
        const response = await fetch(patchRawUrl(w), { cache: 'no-cache' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        patchText = await response.text();
        return patchText;
    }

    async function handle(file) {
        save.hidden = true;
        if (savedUrl) URL.revokeObjectURL(savedUrl);
        savedUrl = null;
        if (!file) return;
        if (file.size > MAX_WIDGET_BYTES) {
            show(`That file is too large to be ${w.file}.`, 'error');
            return;
        }
        const text = await file.text();
        if (!new RegExp(`name\\s*=\\s*["']${w.infoName}["']`).test(text)) {
            show(`That doesn't look like manshanko's ${w.name} widget (${w.file}).`, 'error');
            return;
        }
        let patch;
        try {
            show('Loading the patch…', 'busy');
            patch = await loadPatch();
        } catch (error) {
            show(`Couldn't load the patch from ${w.patchRepo} (${error.message}). Check your connection and try again.`, 'error');
            return;
        }
        let patched;
        try {
            patched = applyPatch(text, patch);
        } catch (error) {
            if (error instanceof PatchError && error.kind === 'applied') {
                show('That file is already patched, so you can use it as it is.', 'done');
            } else {
                show(error instanceof PatchError ? error.message : `The patch couldn't be applied (${error.message}).`, 'error');
            }
            return;
        }
        const changes = parsePatch(patch).length;
        savedUrl = URL.createObjectURL(new Blob([patched], { type: 'text/plain' }));
        save.href = savedUrl;
        save.hidden = false;
        show(`Patched: ${changes} change${changes === 1 ? '' : 's'} applied. Save the file below.`, 'done');
    }

    input.addEventListener('change', () => handle(input.files[0]));
    const card = h(
        'article',
        { class: 'card widget-card patch-card', id: `widget-${w.id}` },
        h('h3', { text: w.name }),
        h('p', { class: 'widget-authors', text: `By ${w.authors}` }),
        h('p', { text: w.description }),
        h('p', { class: 'field-hint', text: w.changes }),
        h(
            'ol',
            { class: 'patch-steps' },
            h(
                'li',
                {},
                'Download ',
                h('code', { text: w.file }),
                " from manshanko's ",
                external(folderUrl(w), 'repository'),
                '.'
            ),
            h(
                'li',
                {},
                h('label', { for: input.id, text: 'Choose the file you downloaded, or drop it on this box:' }),
                input
            ),
            h('li', {}, 'Save the patched file and put it in your widgets folder.')
        ),
        status,
        save,
        h(
            'p',
            { class: 'field-hint' },
            "manshanko doesn't allow these widgets to be shared, so this page never stores or downloads them. The ",
            external(patchFolderUrl(w), 'patch'),
            ` from ${w.patchRepo} is applied in your browser, to the file you choose.`
        )
    );
    card.addEventListener('dragover', (event) => {
        event.preventDefault();
        card.classList.add('dropping');
    });
    card.addEventListener('dragleave', () => card.classList.remove('dropping'));
    card.addEventListener('drop', (event) => {
        event.preventDefault();
        card.classList.remove('dropping');
        handle(event.dataTransfer.files[0]);
    });
    return card;
}

function start() {
    setUpThemeSwitch();
    document.getElementById('widget-list').append(...WIDGETS.map(widgetCard));
    document.getElementById('patched-list').append(...PATCHED_WIDGETS.map(patchedCard));
}

if (typeof document !== 'undefined') start();
