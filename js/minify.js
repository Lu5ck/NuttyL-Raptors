// Lua 5.1 minifier: drops comments and whitespace, keeps every token as is.
// Tokens are never renamed, so the compiled code is identical to the source.

const WORD_CHAR = /[A-Za-z0-9_]/;
const NAME_START = /[A-Za-z_]/;
const DIGIT = /[0-9]/;
const SPACE = /[ \t\r\n\f\v]/;
const OPERATORS = ['...', '..', '==', '~=', '<=', '>='];
const SINGLE_OPERATORS = '+-*/%^#<>=(){}[];:,.';

// Length of a long bracket opener at `i` ('[[', '[==[', ...), or 0.
function longBracketLevel(src, i) {
    if (src[i] !== '[') return -1;
    let j = i + 1;
    while (src[j] === '=') j++;
    return src[j] === '[' ? j - i - 1 : -1;
}

function skipLongBracket(src, i, level) {
    const close = `]${'='.repeat(level)}]`;
    const end = src.indexOf(close, i + level + 2);
    if (end === -1) throw new Error('Unfinished long string or comment');
    return end + close.length;
}

/** Splits Lua source into tokens, dropping comments and whitespace. */
export function tokenize(src) {
    const tokens = [];
    let i = 0;
    while (i < src.length) {
        const ch = src[i];

        if (SPACE.test(ch)) {
            i++;
            continue;
        }

        if (ch === '-' && src[i + 1] === '-') {
            const level = longBracketLevel(src, i + 2);
            if (level >= 0) {
                i = skipLongBracket(src, i + 2, level);
            } else {
                const end = src.indexOf('\n', i);
                i = end === -1 ? src.length : end + 1;
            }
            continue;
        }

        const level = longBracketLevel(src, i);
        if (level >= 0) {
            const end = skipLongBracket(src, i, level);
            tokens.push({ type: 'string', value: src.slice(i, end) });
            i = end;
            continue;
        }

        if (ch === '"' || ch === "'") {
            let j = i + 1;
            while (j < src.length && src[j] !== ch) {
                if (src[j] === '\n') throw new Error('Unfinished string');
                j += src[j] === '\\' ? 2 : 1;
            }
            if (j >= src.length) throw new Error('Unfinished string');
            tokens.push({ type: 'string', value: src.slice(i, j + 1) });
            i = j + 1;
            continue;
        }

        // Numerals follow Lua 5.1's read_numeral: digits and dots, an optional
        // exponent sign, then any letters, digits or underscores (hex)
        if (DIGIT.test(ch) || (ch === '.' && DIGIT.test(src[i + 1] ?? ''))) {
            let j = i;
            while (j < src.length && /[0-9.]/.test(src[j])) j++;
            if (/[eE]/.test(src[j] ?? '')) {
                j++;
                if (/[+-]/.test(src[j] ?? '')) j++;
            }
            while (j < src.length && WORD_CHAR.test(src[j])) j++;
            tokens.push({ type: 'number', value: src.slice(i, j) });
            i = j;
            continue;
        }

        if (NAME_START.test(ch)) {
            let j = i + 1;
            while (j < src.length && WORD_CHAR.test(src[j])) j++;
            tokens.push({ type: 'name', value: src.slice(i, j) });
            i = j;
            continue;
        }

        const op = OPERATORS.find((o) => src.startsWith(o, i));
        if (op) {
            tokens.push({ type: 'op', value: op });
            i += op.length;
            continue;
        }

        if (SINGLE_OPERATORS.includes(ch)) {
            tokens.push({ type: 'op', value: ch });
            i++;
            continue;
        }

        throw new Error(`Unexpected character '${ch}'`);
    }
    return tokens;
}

// Whether two tokens written back to back would read as something else.
function needsSpace(prev, next) {
    const a = prev.value.at(-1);
    const b = next.value[0];
    if (WORD_CHAR.test(a) && WORD_CHAR.test(b)) return true; // `local x`, `1 and`
    if (prev.type === 'number' && b === '.') return true; // `1 ..x`
    if (a === '.' && b === '.') return true; // `.. ...`
    if (a === '-' && b === '-') return true; // `- -1` is not a comment
    if (a === '[' && (b === '[' || b === '=')) return true; // `t[ [[s]] ]`
    if ('=<>~'.includes(a) && b === '=') return true;
    return false;
}

/** Joins tokens back into the shortest equivalent source. */
export function joinTokens(tokens) {
    let out = '';
    let prev = null;
    for (const token of tokens) {
        if (prev && needsSpace(prev, token)) out += ' ';
        out += token.value;
        prev = token;
    }
    return out;
}

/** Minifies Lua source without changing what it compiles to. */
export function minify(src) {
    return joinTokens(tokenize(src));
}
