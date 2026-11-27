// Anger windows as the wave files compute them, for showing on the page.
// Mirrors lua/waves/*.lua at 12 players and the default spawn multiplier.

/** How much a longer queen time stretches the queenling schedule (70-125) */
function queenStretch(queenTimeMult) {
    const mult = Math.max(1, queenTimeMult);
    return (mult * 125 / 1.3 - 70) / (125 - 70);
}

/** A queen-timed anger value, as queenAnger() in the wave files */
export function queenAnger(anger, queenTimeMult) {
    return Math.floor(70 + (anger - 70) * queenStretch(queenTimeMult));
}

/** When Doombringers arrive, as in lua/waves/doombringer.lua */
export function doombringerAnger(queenCount, queenHpMult, queenTimeMult) {
    // The epic queen's health is 1,250,000 times the queen HP multiplier
    const angerScale = Math.min(10, (queenHpMult / 1.3) * 0.9);
    const threshold = 20;
    const exponentialPart =
        10 * 1.06 ** Math.max(0, Math.min(queenCount, threshold) - 8);
    const extraQueens = Math.max(0, queenCount - threshold);
    const linearPart =
        extraQueens <= 80
            ? 0.6 * extraQueens - (extraQueens * extraQueens) / 270
            : 24.3 + (extraQueens - 80) * 0.15;
    const delay = 40;
    return (
        Math.max(1, queenTimeMult) * 100 +
        Math.ceil(angerScale * (exponentialPart + linearPart)) +
        delay
    );
}

/** Resolves one window bound: a number, { q, minus }, or 'doom' */
function resolveBound(bound, ctx) {
    if (bound === undefined) return null;
    if (bound === 'doom') {
        return Math.round(
            doombringerAnger(ctx.queenCount, ctx.queenHpMult, ctx.queenTimeMult)
        );
    }
    if (typeof bound === 'object') {
        return queenAnger(bound.q, ctx.queenTimeMult) - (bound.minus ?? 0);
    }
    return bound;
}

/** A wave window with numbers filled in; `to` is null for the rest of the game */
export function resolveWindow(window, ctx) {
    return {
        label: window.label ?? '',
        from: resolveBound(window.from, ctx),
        to: resolveBound(window.to, ctx),
        stretches: [window.from, window.to].some(
            (b) => typeof b === 'object' || b === 'doom'
        ),
    };
}

/** "70–85", "85+" */
export function formatWindow({ from, to }) {
    return to === null ? `${from}+` : `${from}–${to}`;
}
