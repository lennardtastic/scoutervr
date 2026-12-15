/** Font family names used on the HUD canvas. */
export const SEGMENT_FONT = 'DSEG7';
export const MONO_FONT = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

/**
 * Loads the DSEG7 segment font (OFL, vendored in public/fonts). Canvas text
 * silently falls back to another font if this hasn't finished, so await it
 * before the first draw. Resolves even on failure — a fallback font beats no HUD.
 */
export async function loadHudFonts(): Promise<void> {
  try {
    const url = new URL('fonts/DSEG7Classic-Bold.woff2', document.baseURI).href;
    const face = new FontFace(SEGMENT_FONT, `url(${url}) format('woff2')`);
    document.fonts.add(await face.load());
  } catch (err) {
    console.warn('Segment font failed to load; using fallback', err);
  }
}
