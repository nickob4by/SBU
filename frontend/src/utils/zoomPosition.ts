/**
 * Returns the active root CSS `zoom` factor (e.g., 1.1 on desktop/tablet >= 768px, 1 on mobile).
 */
export const getPageZoom = (): number => {
  if (typeof window === 'undefined') return 1;
  const raw = parseFloat(getComputedStyle(document.documentElement).zoom || '1');
  return Number.isFinite(raw) && raw > 0 ? raw : 1;
};

/**
 * Converts visual viewport coordinates (`clientX`/`clientY`, `getBoundingClientRect()`,
 * `window.innerWidth`/`innerHeight`) into local CSS coordinates for a `position: fixed`
 * element whose containing root (`html`) has `zoom` applied.
 */
export const toZoomedCssCoord = (visualPx: number): number => {
  return visualPx / getPageZoom();
};

/**
 * Clamps a floating box of `(width, height)` inside the visual viewport with `margin`.
 * All arguments and returned coordinates are in visual viewport pixels.
 */
export const clampViewportRect = (
  x: number,
  y: number,
  width: number,
  height: number,
  margin = 12
): { x: number; y: number } => {
  return {
    x: Math.max(margin, Math.min(x, window.innerWidth - width - margin)),
    y: Math.max(margin, Math.min(y, window.innerHeight - height - margin)),
  };
};
