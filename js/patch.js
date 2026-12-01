// Applies a unified diff (the .patch files `git diff` writes) to a text file,
// all in the browser. Used by the widgets page to patch widgets that may not
// be redistributed: the player brings the original file, the page brings the
// patch.

export class PatchError extends Error {
    /** kind: 'invalid' (not a patch), 'applied' (already patched), 'mismatch' */
    constructor(kind, message) {
        super(message);
        this.kind = kind;
    }
}

const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

/** The hunks of a single-file unified diff: [{ oldStart, old: [lines], new: [lines] }] */
export function parsePatch(text) {
    const lines = String(text).replace(/\r\n/g, '\n').split('\n');
    const hunks = [];
    let files = 0;
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].startsWith('--- ')) files++;
        const header = HUNK_HEADER.exec(lines[i]);
        if (!header) continue;
        // The header says how many old and new lines the hunk holds
        let oldLeft = header[2] === undefined ? 1 : Number(header[2]);
        let newLeft = header[4] === undefined ? 1 : Number(header[4]);
        const hunk = { oldStart: Number(header[1]), old: [], new: [], oldNoNewline: false, newNoNewline: false };
        // "\ No newline at end of file" applies to the line just before it:
        // a context line ends both files, a removed line the old, an added line the new
        let last = '';
        const noNewline = () => {
            if (last !== '+') hunk.oldNoNewline = true;
            if (last !== '-') hunk.newNoNewline = true;
        };
        while (oldLeft > 0 || newLeft > 0) {
            i++;
            if (i >= lines.length) throw new PatchError('invalid', 'This patch file is cut short.');
            const line = lines[i];
            // An empty line is a blank context line whose leading space was trimmed
            const mark = line === '' ? ' ' : line[0];
            const body = line.slice(1);
            if (mark === '\\') {
                noNewline();
                continue;
            }
            last = mark;
            if (mark === ' ' && oldLeft > 0 && newLeft > 0) {
                hunk.old.push(body);
                hunk.new.push(body);
                oldLeft--;
                newLeft--;
            } else if (mark === '-' && oldLeft > 0) {
                hunk.old.push(body);
                oldLeft--;
            } else if (mark === '+' && newLeft > 0) {
                hunk.new.push(body);
                newLeft--;
            } else {
                throw new PatchError('invalid', 'This patch file is damaged: a change block has the wrong length.');
            }
        }
        if (lines[i + 1]?.startsWith('\\')) {
            noNewline();
            i++;
        }
        hunks.push(hunk);
    }
    if (files > 1) throw new PatchError('invalid', 'This patch changes more than one file.');
    if (hunks.length === 0) throw new PatchError('invalid', "This doesn't look like a patch file.");
    return hunks;
}

const sameLines = (lines, at, block, loose) =>
    block.every((line, i) => (loose ? lines[at + i]?.trimEnd() === line.trimEnd() : lines[at + i] === line));

/** Where `block` occurs, searching outward from `expected`, not before `from` */
function findBlock(lines, block, expected, from) {
    for (const loose of [false, true]) {
        const last = lines.length - block.length;
        for (let distance = 0; distance <= lines.length; distance++) {
            for (const at of distance === 0 ? [expected] : [expected - distance, expected + distance]) {
                if (at >= from && at <= last && sameLines(lines, at, block, loose)) return at;
            }
        }
    }
    return -1;
}

/**
 * The patched text. Keeps the file's line endings. Throws a PatchError when
 * the file is already patched or isn't the version the patch was made for.
 */
export function applyPatch(original, patchText) {
    const hunks = parsePatch(patchText);
    const text = String(original);
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    let endsWithNewline = lines.at(-1) === '';
    if (endsWithNewline) lines.pop();

    const result = [];
    let cursor = 0;
    let offset = 0;
    for (const hunk of hunks) {
        const expected = Math.max(0, hunk.oldStart - 1 + offset);
        const at = findBlock(lines, hunk.old, expected, cursor);
        if (at < 0) {
            const alreadyApplied = hunks.every((h) => findBlock(lines, h.new, Math.max(0, h.oldStart - 1), 0) >= 0);
            if (alreadyApplied) throw new PatchError('applied', 'This file already has the changes in it.');
            throw new PatchError(
                'mismatch',
                "This file isn't the version the patch was made for, so the changes don't fit. Download the file again from its repository."
            );
        }
        result.push(...lines.slice(cursor, at), ...hunk.new);
        cursor = at + hunk.old.length;
        offset = at - (hunk.oldStart - 1) + hunk.new.length - hunk.old.length;
        // A change that reaches the end of the file decides its final newline
        if (cursor === lines.length) endsWithNewline = !hunk.newNoNewline;
    }
    result.push(...lines.slice(cursor));
    return result.join(eol) + (endsWithNewline ? eol : '');
}
