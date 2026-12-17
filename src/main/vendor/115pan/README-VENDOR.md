# 115pan-node (vendored)

Source: npm package `115pan-node@0.0.2` (MIT license), https://www.npmjs.com/package/115pan-node
`src/client.ts` has one type-only interface-merging block removed so Node 24's built-in
TypeScript type stripping can load it directly in Electron main (no build step).
The SDK is used for optional 115 cookie/QR login, directory listing and file lookup.
It is a community/unofficial client for 115's web endpoints, not an official 115 Open
Platform SDK. Runtime dependencies: `lz4js` (MIT) via the project package.json.
