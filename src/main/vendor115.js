'use strict';

const path = require('node:path');
const { pathToFileURL } = require('node:url');

let sdkPromise = null;

// The vendored 115pan-node source is ESM TypeScript. Electron 45 bundles Node
// 24 which can strip the erasable type syntax at load time. Keep the import lazy
// so a missing optional component never prevents the rest of the app starting.
function load115Sdk() {
  if (!sdkPromise) {
    const entry = pathToFileURL(path.join(__dirname, 'vendor', '115pan', 'index.ts')).href;
    sdkPromise = import(entry).catch((error) => {
      sdkPromise = null;
      throw new Error(`115 网盘组件加载失败：${error?.message || error}`);
    });
  }
  return sdkPromise;
}

module.exports = { load115Sdk };
