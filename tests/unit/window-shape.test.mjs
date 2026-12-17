import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { WINDOW_CORNER_RADIUS, roundedShapeRects } = require('../../src/main/window-shape.js');

test('roundedShapeRects makes a symmetric rounded rectangle with the requested radius', () => {
  const w = 1040, h = 920, r = 28;
  assert.equal(WINDOW_CORNER_RADIUS, r);
  const rects = roundedShapeRects(w, h, r);
  assert.equal(rects.length, 2 * r + 1);
  assert.ok(rects.every((x) => x.x >= 0 && x.y >= 0 && x.width > 0 && x.height > 0 && x.x + x.width <= w && x.y + x.height <= h));

  const top = rects.filter((rect) => rect.height === 1 && rect.y < r);
  const bottom = rects.filter((rect) => rect.height === 1 && rect.y >= h - r);
  const middle = rects.find((rect) => rect.height > 1);
  assert.equal(top.length, r);
  assert.equal(bottom.length, r);
  assert.deepEqual(middle, { x: 0, y: r, width: w, height: h - 2 * r });

  // Top rows curve inward; the middle starts at full width; bottom mirrors top.
  assert.deepEqual(top[0], { x: 23, y: 0, width: w - 46, height: 1 });
  assert.ok(top[0].x > 0, 'extreme corner is outside the rounded region');
  assert.ok(top[r - 1].x < 2, 'row before the middle is nearly full width');
  assert.deepEqual(bottom[0], { x: top[0].x, y: h - 1, width: top[0].width, height: 1 });
  assert.equal(bottom[bottom.length - 1].x, top[r - 1].x);
  // Each row is unique and every row from top to bottom is covered.
  assert.equal(new Set(rects.map((rect) => rect.y)).size, rects.length);
});

test('roundedShapeRects degrades to a full rectangle for zero radius and clamps tiny sizes', () => {
  assert.deepEqual(roundedShapeRects(300, 200, 0), [{ x: 0, y: 0, width: 300, height: 200 }]);
  const tiny = roundedShapeRects(8, 8, 28);
  assert.equal(tiny.length, 8);
  assert.ok(tiny.every((rect) => rect.x >= 0 && rect.y >= 0 && rect.width > 0 && rect.height > 0 && rect.x + rect.width <= 8 && rect.y + rect.height <= 8));
  assert.equal(tiny[0].width, 2, 'radius is clamped to half the shorter side');
});
