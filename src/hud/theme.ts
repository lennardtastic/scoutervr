/** HUD colour theme. Mutable so settings (Phase 2) can recolour the HUD live. */
export interface Theme {
  /** Primary HUD colour, e.g. '#39ff6a'. */
  color: string;
  /** Same colour at low alpha, for "unlit" segments and outlines. */
  dim: string;
  /** Same colour at mid alpha, for secondary text. */
  soft: string;
}

export function makeTheme(hex: string): Theme {
  const n = parseInt(hex.replace('#', ''), 16);
  const rgb = `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
  return { color: hex, dim: `rgba(${rgb}, 0.18)`, soft: `rgba(${rgb}, 0.65)` };
}

export const theme: Theme = makeTheme('#39ff6a');

export function setThemeColor(hex: string): void {
  Object.assign(theme, makeTheme(hex));
}
