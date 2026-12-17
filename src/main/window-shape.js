'use strict';

// Windows 11 Mica is painted by DWM behind the whole window rectangle, so a
// CSS `#app { border-radius }` alone leaves the four outer corners square.
// Electron's setShape() sets the real window region (pixels and mouse events
// outside it fall through), which clips the Mica layer too. One 1px strip per
// rounded row plus one full-width middle rectangle keeps the region exact and
// cheap to rebuild while resizing.
const WINDOW_CORNER_RADIUS = 28; // DIP — close to the 31px daily-pick/dialog family

function roundedShapeRects(width, height, radius = WINDOW_CORNER_RADIUS) {
  const w = Math.max(1, Math.round(Number(width) || 0));
  const h = Math.max(1, Math.round(Number(height) || 0));
  const r = Math.max(0, Math.min(Number(radius) || 0, w / 2, h / 2));
  if (r < 1) return [{ x: 0, y: 0, width: w, height: h }];

  const rows = Math.ceil(r);
  const rects = [];
  const top = [];
  for (let y = 0; y < rows; y += 1) {
    const dy = r - (y + 0.5);
    const inset = Math.max(0, Math.ceil(r - Math.sqrt(Math.max(0, r * r - dy * dy))));
    const rowWidth = w - inset * 2;
    if (rowWidth > 0) top.push({ x: inset, y, width: rowWidth, height: 1 });
  }
  rects.push(...top);
  const middleHeight = h - rows * 2;
  if (middleHeight > 0) rects.push({ x: 0, y: rows, width: w, height: middleHeight });
  for (const row of top) rects.push({ ...row, y: h - 1 - row.y });
  return rects;
}

module.exports = { WINDOW_CORNER_RADIUS, roundedShapeRects };
