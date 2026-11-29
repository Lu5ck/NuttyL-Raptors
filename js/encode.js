// Base64URL without padding, over the UTF-8 bytes of the text.
// This is the format BAR expects for tweakdefs and tweakunits.
// Adapted from the NuttyB CE Configurator (Apache License 2.0); see NOTICE.

export function encode(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary)
        .replaceAll('+', '-')
        .replaceAll('/', '_')
        .replace(/=+$/, '');
}

/** Base64URL without padding, of raw bytes */
export function encodeBytes(bytes) {
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

/** Raw bytes from Base64URL; throws on anything that isn't Base64URL */
export function decodeBytes(code) {
    if (!/^[A-Za-z0-9_-]*$/.test(code)) throw new Error('Not Base64URL');
    const base64 = code.replaceAll('-', '+').replaceAll('_', '/');
    const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
    return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

export function decode(code) {
    const base64 = code.replaceAll('-', '+').replaceAll('_', '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
}
