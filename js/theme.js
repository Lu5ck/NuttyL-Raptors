// Auto follows the system setting; Light and Dark override it. The choice is
// kept in this browser only, and index.html applies it before the page draws.

const THEME_KEY = 'nuttyl-configurator-theme';

function applyTheme(theme) {
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
}

export function setUpThemeSwitch() {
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
