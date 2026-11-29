const THEME_STORAGE_KEY = 'cb_theme';

/**
 * Initializes light/dark theme persistence and toggles the document data-theme attribute.
 * @param {HTMLButtonElement} toggleButton
 * @returns {void}
 */
export function initThemeToggle(toggleButton) {
  const prefersDark =
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  let dark = saved ? saved === 'dark' : prefersDark;

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    toggleButton.setAttribute('aria-pressed', String(dark));
    toggleButton.textContent = dark ? 'Light theme' : 'Dark theme';
  }

  toggleButton.addEventListener('click', () => {
    dark = !dark;
    localStorage.setItem(THEME_STORAGE_KEY, dark ? 'dark' : 'light');
    applyTheme();
  });

  applyTheme();
}
