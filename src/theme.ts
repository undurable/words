import type { Theme } from './types';

/** The `sheet` token per scheme (spec §8), for the browser's own chrome. */
const SHEET: Record<Theme, string> = { light: '#F5F8F8', dark: '#141D21' };

/**
 * Applies a chosen theme through `data-theme` (spec §8), or follows the
 * system with null. The `theme-color` metas in index.html carry a media
 * query each; with a choice, both take the chosen sheet color.
 */
export function applyTheme(theme: Theme | null) {
  const root = document.documentElement;
  if (theme) root.dataset.theme = theme;
  else delete root.dataset.theme;
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    const scheme: Theme = m.media.includes('dark') ? 'dark' : 'light';
    m.content = SHEET[theme ?? scheme];
  });
}
