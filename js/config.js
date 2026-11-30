// What the configurator offers, and which lobby commands and Lua files each
// choice produces. Lua paths are relative to the root of the main branch.
// Adapted from the NuttyB CE Configurator (Apache License 2.0); see NOTICE.

export const REPOSITORY = 'Lu5ck/NuttyL-Raptors';
export const DEFAULT_REF = 'main';
export const PAGE_URL = 'https://lu5ck.github.io/NuttyL-Raptors/';

/** Maximum length of one `!bset` command, prefix included */
export const MAX_SLOT_SIZE = 16_000;
/** tweakdefs, tweakdefs1 ... tweakdefs29, and the same for tweakunits */
export const MAX_SLOTS_PER_TYPE = 30;
/** Room kept for the command prefix, e.g. '!bset tweakunits29 ' */
export const COMMAND_PREFIX_RESERVE = 20;
// ── Lobby flood limit ────────────────────────────────────
// Teiserver allows 200 messages in a burst, then one more every 0.3 s, and
// disconnects anyone who goes over ("Flood protection"). It counts each
// network read: every chat line is sent separately, and a long line can
// arrive as several packets.
export const FLOOD_BURST = 200;
export const FLOOD_REFILL_SECONDS = 0.3;
/** Messages left unused for the lobby's own traffic */
export const FLOOD_HEADROOM = 50;
/** Bytes per network packet, so a long line counts once per this many bytes */
export const PACKET_BYTES = 1400;
// Chobby sends a paste bigger than this many bytes in batches of at most
// that size, one batch every 4 seconds
export const CHOBBY_BATCH_BYTES = 20_000;
export const CHOBBY_BATCH_SECONDS = 4;

// ── Choices ──────────────────────────────────────────────

const STARTBOX_CENTRE =
    'eJyrViouSSwqScqvSC1WsoquVirIz6kEMyqUrAx0lCqVrAxqdcA8IwPsfCMDmAhufixIBNloCyOwnIURVKmhoTlYwNDQvDa2NrYWACKWKrE';
const STARTBOX_SIDES =
    'eJyrViouSSwqScqvSC1WsoquVirIz6kEMyqUrAx0lCqVrAxqdcA8MxMw18jAoDYWJISs0tDcFEWtkYEBkuLYWgB8QR53';

function centreMap(name, teamSize, extra = []) {
    return [
        `!map ${name}`,
        ...extra,
        '!addbox 82 82 117 117 2',
        '!clearbox 1',
        `!bset mapmetadata_startbox_override ${STARTBOX_CENTRE}`,
        `!teamsize ${teamSize}`,
    ];
}

function sidesMap(name, teamSize) {
    return [
        `!map ${name}`,
        '!addbox 0 0 64 200 1',
        '!addbox 175 0 200 200 2',
        `!bset mapmetadata_startbox_override ${STARTBOX_SIDES}`,
        `!teamsize ${teamSize}`,
    ];
}

export const MAPS = {
    'Full Metal Plate (12P)': centreMap('Full Metal Plate', 12),
    'Raptor Crater (16P)': centreMap('Raptor Crater', 16),
    'Raptor Crater Inverted (16P)': centreMap('Raptor Crater', 16, [
        '!disablemapdamage 0',
        '!debugcommands invertmap',
    ]),
    'Special Hotstepper (16P)': [
        ...centreMap('Special Hotstepper', 16).slice(0, -1),
        '!map_lavatiderhythm disabled',
        '!teamsize 16',
    ],
    'To Kill The Middle (12P)': centreMap('To Kill The Middle', 12),
    'Ancient Bastion Remake (8P)': [
        '!map Ancient Bastion Remake',
        '!addbox 0 0 100 200 1',
        '!addbox 175 0 200 200 2',
        '!bset mapmetadata_startbox_override eJyrViouSSwqScqvSC1WsoquVirIz6kEMyqUrAx0lCqVrAxqdcA8QwMI38jAoDYWJIas1NDcFEWxEYri2FoAk2Qeng',
        '!teamsize 8',
    ],
    'Ancient Vault (12P)': [
        '!map Ancient Vault',
        '!addbox 0 0 200 120 1',
        '!addbox 0 180 200 200 2',
        '!bset mapmetadata_startbox_override eJyrViouSSwqScqvSC1WsoquVirIz6kEMyqUrAx0lCqVrAxqdcA8IwMI39DIoDYWJIap1NACXbGRAUhxbC0Ak40enA',
        '!teamsize 12',
    ],
    'Bismuth Valley (8P)': sidesMap('Bismuth Valley', 8),
    'Darkside (12P)': sidesMap('Darkside', 12),
    'Flats and Forests (12P)': sidesMap('Flats and Forests', 12),
    'Special Creek (12P)': [
        '!map Special Creek',
        '!addbox 158 0 200 200 2',
        '!bset mapmetadata_startbox_override eJyrViouSSwqScqvSC1WsoquVirIz6kEMyqUrAx0lCqVrAxqdcA8IwMI38jAoDYWJIas1NDUAo_i2FoAk70eoA',
        '!teamsize 12',
    ],
    'Starwatcher (8P)': sidesMap('Starwatcher', 8),
};

/** Start options. queenTimeMult also stretches the queen-timed waves. */
export const START_OPTIONS = {
    'No rush': {
        queenTimeMult: 1.3,
        commands: [
            '!raptor_queentimemult 1.3',
            '!raptor_spawncountmult 3',
            '!raptor_firstwavesboost 4',
            '!raptor_graceperiodmult 3',
        ],
    },
    'No rush solo': {
        queenTimeMult: 1.3,
        commands: [
            '!raptor_queentimemult 1.3',
            '!raptor_spawncountmult 3',
            '!raptor_firstwavesboost 3',
            '!raptor_graceperiodmult 3',
        ],
    },
    'Zero grace': {
        queenTimeMult: 1.4,
        commands: [
            '!raptor_queentimemult 1.4',
            '!raptor_spawncountmult 3',
            '!raptor_firstwavesboost 3',
            '!raptor_graceperiodmult 0.1',
        ],
    },
    Surrounded: {
        queenTimeMult: 1.3,
        commands: [
            '!raptor_queentimemult 1.3',
            '!raptor_spawncountmult 3',
            '!raptor_firstwavesboost 6',
            '!raptor_graceperiodmult 3',
            '!addbox 60 60 140 140 1',
            '!clearbox 2',
            '!bset mapmetadata_startbox_override eJyrViouSSwqScqvSC1WsoquVirIz6kEMyqUrMwMdJQqQVStDphvaAIRMDQxqI0FiSErhkjBlBoZQPhGBiClsbUAjyEepA',
            '!raptor_raptorstart avoid',
        ],
    },
};

export const MILITARY_TIERS = {
    None: 'lua/military-units.template.lua{MIN_TIER=4}',
    T3: 'lua/military-units.template.lua{MIN_TIER=3}',
    'T2-T3': 'lua/military-units.template.lua{MIN_TIER=2}',
    'T1-T3': null,
};

export const EFFECTS_REDUCTION = {
    Off: null,
    Light: 'lua/effects-reduction.template.lua{LEVEL=1}',
    Medium: 'lua/effects-reduction.template.lua{LEVEL=2}',
    Heavy: 'lua/effects-reduction.template.lua{LEVEL=3}',
};

/** T3 unit launchers: at most one of them */
export const UNIT_LAUNCHERS = {
    v1: {
        label: 'T3 unit launcher v1',
        description:
            'Adds 19 launchers to the Epic Commando: single units such as Meatball, Javelin and Demon, plus random T1-T3 launchers for each faction',
        tweakdefs: 'lua/unit-launchers-v1.lua',
    },
    v2: {
        label: 'T3 unit launcher v2',
        description: 'Launches a random Titan, Behemoth, Juggernaut or Sol Invictus',
        tweakdefs: 'lua/unit-launchers-v2.lua',
    },
};

/** Extra economy: at most one, since both create the same T4 buildings */
export const ECO_EXTRAS = {
    t4: {
        label: 'T4 eco',
        description:
            'T4 fusion reactors and energy converters for T2 constructors and T3 aides; T4 is non-explosive',
        tweakdefs: 'lua/eco-t4.lua',
    },
    upgradable: {
        label: 'Upgradable eco',
        description:
            'Fusion reactors and energy converters upgrade in place by building the next tier on top, up to T4; T4 is non-explosive',
        tweakdefs: 'lua/upgradable-eco.lua',
    },
};

/** On/off options and the Lua file each one adds */
export const TOGGLES = {
    isCorComXp: {
        label: 'Cortex commander XP sharing',
        description:
            "Turrets and combat units Cortex commanders build start with the commander's experience and pass a share of theirs back, as Armada commanders always do",
        tweakdefs: 'lua/commander-xp-cor.lua',
    },
    isLegComXp: {
        label: 'Legion commander XP sharing',
        description:
            "Turrets and combat units Legion commanders build start with the commander's experience and pass a share of theirs back, as Armada commanders always do; from level 4, their drones and bot cannons share at the same rate",
        tweakdefs: 'lua/commander-xp-leg.lua',
    },
    isCrossFactionT2: {
        label: 'Cross-faction T2 labs',
        description: "Build other factions' T2 labs at 70% extra cost",
        tweakdefs: 'lua/cross-faction-t2.lua',
    },
    isDefencesT4: {
        label: 'T4 defences',
        description: 'Tier 4 defensive structures',
        tweakdefs: 'lua/defences-t4.lua',
    },
    isRFLRPCRebalance: {
        label: 'RFLRPC Rebalance',
        description: 'Rebalance for Ragnarok, Calamity and Starfall',
        tweakunits: 'lua/rflrpc-rebalance.lua',
    },
    isRFLRPCT4: {
        label: 'T4 RFLRPC',
        description: 'More powerful, T4 versions of Ragnarok, Calamity and Starfall',
        tweakdefs: 'lua/rflrpc-t4.lua',
    },
    isTumbleweedLauncher: {
        label: 'Epic Tumbleweed launcher',
        description: 'Launches Epic Tumbleweeds: huge damage, with friendly fire',
        tweakdefs: 'lua/unit-launchers-tumbleweed.lua',
    },
    isMegaNuke: {
        label: 'Mega Nuke',
        description:
            'One huge nuke silo per player with a 5000-wide blast; raptors lose their anti-nukes',
        tweakunits: 'lua/mega-nuke.lua',
    },
    isT3GeoWalls: {
        label: 'T3 Geo + Walls',
        description: 'T3 geothermal plants and T3 walls',
        tweakdefs: 'lua/geo+walls-t3.lua',
    },
    isReducedDeathEffects: {
        label: 'Reduced death effects',
        description:
            'Hides death and crash particles; explosion damage and wrecks stay the same',
        tweakdefs: 'lua/death-effects-reduction.lua',
    },
};

// ── Waves ────────────────────────────────────────────────
// Anger windows as set in each wave file. A number is fixed; { q } is a
// queen-timed value that stretches with raptor_queentimemult ({ q, minus }
// subtracts after stretching); 'doom' is the Doombringer's own formula.
// A window without `to` lasts for the rest of the game.

export const WAVES = [
    {
        id: 'hive-assault-basic',
        name: 'Hive assault',
        description: 'Squads of 25 basic hive assault raptors from the start',
        windows: [{ from: 0, to: 40 }],
    },
    {
        id: 'land-swarmer-t3',
        name: 'T3 swarmers',
        description: 'Squads of 25 T3 swarmers from the start',
        windows: [{ from: 0, to: 40 }],
    },
    {
        id: 'air-scout-t2',
        name: 'T2 air scouts',
        description: 'A short burst of 25-strong air scout squads, picked often',
        windows: [{ from: 20, to: 26 }],
    },
    {
        id: 'land-assault-raptor',
        name: 'T4 land assault raptors',
        description: 'Early T4 raiders: v2 one at a time, then v1 in pairs',
        windows: [
            { label: 'v2', from: 33, to: 50 },
            { label: 'v1', from: 51, to: 64 },
        ],
    },
    {
        id: 'evolved-motort4',
        name: 'T4 evolved artillery',
        description: 'Special squads of 12 that shell from 2500 away',
        windows: [{ from: 50, to: 300 }],
    },
    {
        id: 'hive-assault-heavy',
        name: 'Heavy hive assault',
        description: 'Squads of 25 heavy hive assault raptors',
        windows: [{ from: 55, to: 70 }],
    },
    {
        id: 'matrona',
        name: 'Matronas',
        description: 'Stronger copies of the four matriarchs',
        windows: [
            { label: 'Matrona, Pyro', from: 55, to: { q: 90, minus: 1 } },
            { label: 'Acid', from: 60 },
            { label: 'Paralyzing', from: 65 },
        ],
    },
    {
        id: 'apex-tentacles-v2',
        name: 'Apex v2 tentacles',
        description: "BAR's high-trajectory Apex tentacles, on BAR's stats. They strike anywhere on the map.",
        windows: [
            { label: 'Basic', from: 60 },
            { label: 'Acid, EMP, brood', from: 75 },
        ],
    },
    {
        id: 'mini-queen',
        name: 'Queenlings',
        description: 'Three mini-queens that take turns',
        windows: [
            { label: 'Prima', from: 70, to: { q: 85 } },
            { label: 'Secunda', from: { q: 90 }, to: { q: 105 } },
            { label: 'Tertia', from: { q: 110 }, to: { q: 125 } },
        ],
    },
    {
        id: 'arm-com-boss',
        name: 'Arm Com Boss',
        description: 'A raptor-side Armada boss commander',
        windows: [{ from: 70 }],
    },
    {
        id: 'hive-assault-superheavy',
        name: 'Superheavy hive assault',
        description: 'A short burst of 25-strong superheavy hive assault squads',
        windows: [{ from: 80, to: 85 }],
    },
    {
        id: 'consort',
        name: 'Raptor Consort',
        description: 'A penguin king with laser eyes and snowball barrages',
        windows: [{ from: { q: 85 } }],
    },
    {
        id: 'air-kamikaze-t2',
        name: 'T2 kamikaze flyers',
        description: 'Three short bursts of 55-strong kamikaze flyer squads',
        windows: [
            { from: 100, to: 105 },
            { from: 112, to: 117 },
            { from: 124, to: 129 },
        ],
    },
    {
        id: 'doombringer',
        name: 'Doombringer',
        description: 'Late-game backup for the queens, sooner with fewer queens',
        windows: [{ from: 'doom' }],
    },
].map((wave) => ({ ...wave, file: `lua/waves/${wave.id}.lua` }));

/** The five waves of the old Mini Bosses tweak, offered as a quick pick */
export const MINI_BOSSES_WAVES = [
    'land-assault-raptor',
    'matrona',
    'mini-queen',
    'consort',
    'doombringer',
];

// ── Defaults and presets ─────────────────────────────────

export const DEFAULT_CONFIGURATION = {
    gameMap: 'Full Metal Plate (12P)',
    start: 'No rush',
    lobbyName: '',
    queenCount: 12,
    queenHpMult: 1.3,
    raptorHpMult: 1.3,
    waves: ['apex-tentacles-v2'],
    incomeMult: 1,
    buildPowerMult: 1,
    buildDistMult: 1.5,
    t3AideCap: 1,
    extraEco: 'none',
    isCorComXp: false,
    isLegComXp: false,
    isCrossFactionT2: true,
    enabledMilitaryTiers: 'T2-T3',
    isDefencesT4: false,
    isRFLRPCRebalance: true,
    isRFLRPCT4: false,
    unitLauncher: 'v1',
    isTumbleweedLauncher: false,
    isMegaNuke: false,
    isT3GeoWalls: false,
    effectsReduction: 'Light',
    isReducedDeathEffects: true,
};

/** The Normal preset; the other presets change only what they list */
const NORMAL = {
    queenCount: 12,
    queenHpMult: 1.3,
    raptorHpMult: 1.3,
    incomeMult: 1,
    buildPowerMult: 1,
    buildDistMult: 1.5,
    t3AideCap: 1,
    waves: ['apex-tentacles-v2'],
    unitLauncher: 'v1',
    isDefencesT4: false,
    isRFLRPCT4: false,
    enabledMilitaryTiers: 'T2-T3',
};

/** Very Hard: Hard with 30 queens and the five Mini Bosses waves; Insane starts from it */
const VERY_HARD = {
    ...NORMAL,
    queenCount: 30,
    raptorHpMult: 2,
    queenHpMult: 2,
    waves: [...MINI_BOSSES_WAVES, 'apex-tentacles-v2'],
};

/** A preset sets only the values it lists and leaves the rest alone */
export const PRESETS = [
    {
        id: 'very-easy',
        name: 'Very Easy',
        description: 'Normal with 6 queens, 0.7× raptor and queen HP and no Apex v2 tentacles',
        configuration: {
            ...NORMAL,
            queenCount: 6,
            raptorHpMult: 0.7,
            queenHpMult: 0.7,
            waves: [],
        },
    },
    {
        id: 'easy',
        name: 'Easy',
        description: 'Normal with 8 queens, 1× raptor and queen HP and no Apex v2 tentacles',
        configuration: {
            ...NORMAL,
            queenCount: 8,
            raptorHpMult: 1,
            queenHpMult: 1,
            waves: [],
        },
    },
    {
        id: 'normal',
        name: 'Normal',
        description:
            '12 queens, 1.3× raptor and queen HP, 1× income and the Apex v2 tentacles. No T4 defences or T4 RFLRPC.',
        configuration: NORMAL,
    },
    {
        id: 'hard',
        name: 'Hard',
        description: 'Normal with 20 queens and 2× raptor and queen HP',
        configuration: {
            ...NORMAL,
            queenCount: 20,
            raptorHpMult: 2,
            queenHpMult: 2,
        },
    },
    {
        id: 'very-hard',
        name: 'Very Hard',
        description: 'Hard with 30 queens and the five Mini Bosses waves',
        configuration: VERY_HARD,
    },
    {
        id: 'insane',
        name: 'Insane',
        description: 'Very Hard with 100 queens, plus Hive assault, T3 swarmers and T4 evolved artillery',
        configuration: {
            ...VERY_HARD,
            queenCount: 100,
            // In the order the waves are listed on the page
            waves: WAVES.map((w) => w.id).filter((id) =>
                [...MINI_BOSSES_WAVES, 'apex-tentacles-v2', 'hive-assault-basic', 'land-swarmer-t3', 'evolved-motort4'].includes(id)
            ),
        },
    },
];

/** Number inputs: limits and step */
export const NUMBER_LIMITS = {
    queenCount: { min: 1, max: 100, step: 1 },
    queenHpMult: { min: 0.1, max: 10, step: 0.1 },
    raptorHpMult: { min: 0.1, max: 10, step: 0.1 },
    incomeMult: { min: 0.1, max: 10, step: 0.1 },
    buildPowerMult: { min: 0.1, max: 10, step: 0.1 },
    buildDistMult: { min: 0.5, max: 10, step: 0.1 },
    t3AideCap: { min: 1, max: 100, step: 1 },
};

// ── Always-on content ────────────────────────────────────

export const BASE_TWEAKS = {
    tweakdefs: [
        'lua/main-defs.lua',
        'lua/defences-t3.lua',
        'lua/lrpc-rebalance.lua',
        'lua/air-rework-t4.lua',
        'lua/mini-artillery-off.lua',
        'lua/shields-faint.lua',
        'lua/beams-ignore-holos.lua',
        // T3 fusion reactors and energy converters
        'lua/eco-t3.lua',
    ],
    tweakunits: [
        'lua/main-units.lua',
        'lua/evocom-leg.lua',
        'lua/evocom-arm.lua',
        'lua/evocom-cor.lua',
    ],
};

/** Lobby commands always sent. $name$ is filled in; $?...?$ is dropped when empty */
export const BASE_COMMANDS = [
    '!preset coop',
    '!teamsize 12',
    '!autobalance off',
    '!assistdronesbuildpowermultiplier 1',
    '!assistdronesenabled enabled',
    '!commanderbuildersbuildpower 1000',
    '!commanderbuildersenabled enabled',
    '!commanderbuildersrange 1000',
    '!disablemapdamage 1',
    '!experimentalextraunits 1',
    '!experimentallegionfaction 1',
    '!experimentalshields bounceeverything',
    '!maxunits 10000',
    '!bSet multiplier_builddistance $buildDistMult$',
    '!bSet multiplier_buildpower $buildPowerMult$',
    '!multiplier_buildtimecost 1',
    '!multiplier_energyconversion 1',
    '!multiplier_energycost 1',
    '!multiplier_energyproduction 1',
    '!multiplier_losrange 1',
    '!multiplier_maxdamage 1',
    '!multiplier_maxvelocity 1',
    '!multiplier_metalcost 1',
    '!multiplier_metalextraction 1',
    '!multiplier_radarrange 1',
    '!bSet multiplier_resourceincome $incomeMult$',
    '!multiplier_shieldpower 2',
    '!multiplier_turnrate 1',
    '!multiplier_weapondamage 1',
    '!multiplier_weaponrange 1',
    '!raptor_difficulty epic',
    '!raptor_spawntimemult 1',
    '!releasecandidates 1',
    '!startenergy 10000',
    '!startenergystorage 10000',
    '!startmetal 10000',
    '!startmetalstorage 10000',
    '!scavunitsforplayers 1',
    '!forceallunits 1',
    '!unit_restrictions_noair 0',
    '!unit_restrictions_noendgamelrpc 0',
    '!unit_restrictions_noextractors 1',
    '!unit_restrictions_nolrpc 0',
    '!unit_restrictions_nonukes 0',
    '!draft_mode disabled',
    '!unit_restrictions_notacnukes 0',
    `$welcome-message This lobby was created using ${PAGE_URL}`,
    '!unit_market 0',
    '!evocom 0',
    '!nowasting all',
    '!bSet unit_restrictions_nonukes 1',
    '!bSet raptor_queen_count $queenCount$',
    '!rename [Mod] NuttyL Raptors $?[$lobbyName$]?$',
    '!bSet draft_mode fair',
    '!balance',
];

/** Load order: lower runs first. Files not listed run last (99). */
export const LUA_PRIORITIES = {
    'lua/main-units.lua': 0,
    'lua/raptor-hp.template.lua': 0,
    'lua/queen-hp.template.lua': 0,
    // Before every other tweakdefs, so units later tweaks add stay buildable
    'lua/military-units.template.lua': 0,
    'lua/evocom-arm.lua': 1,
    'lua/evocom-cor.lua': 1,
    'lua/evocom-leg.lua': 1,
    'lua/main-defs.lua': 2,
    'lua/commander-xp-cor.lua': 2,
    'lua/commander-xp-leg.lua': 2,
    'lua/eco-t3.lua': 3,
    'lua/builders-t3.template.lua': 4,
    'lua/defences-t3.lua': 4,
    'lua/defences-t4.lua': 4,
    // Waves copy raptors after the HP templates have run (priority 5)
    'lua/mega-nuke.lua': 5,
    'lua/cross-faction-t2.lua': 7,
    'lua/lrpc-rebalance.lua': 7,
    // Add build options to the T3 aides builders-t3 creates
    'lua/eco-t4.lua': 9,
    'lua/upgradable-eco.lua': 9,
    'lua/rflrpc-rebalance.lua': 10,
    'lua/rflrpc-t4.lua': 11,
    'lua/air-rework-t4.lua': 12,
    'lua/unit-launchers-v1.lua': 13,
    'lua/unit-launchers-v2.lua': 13,
    'lua/unit-launchers-tumbleweed.lua': 13,
    'lua/geo+walls-t3.lua': 14,
    'lua/mini-artillery-off.lua': 20,
    'lua/shields-faint.lua': 20,
    'lua/beams-ignore-holos.lua': 20,
    'lua/effects-reduction.template.lua': 30,
    'lua/death-effects-reduction.lua': 31,
};
for (const wave of WAVES) LUA_PRIORITIES[wave.file] = 5;
export const DEFAULT_LUA_PRIORITY = 99;
