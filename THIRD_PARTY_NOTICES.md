# Third-party notices

听屿音乐's own source is licensed under the MIT License (see `LICENSE`). It builds on the following third-party work;
their licenses apply to their respective parts.

## Runtime dependencies (installed through npm)

| Component | Use | License |
|---|---|---|
| Electron 45 / Chromium | Desktop runtime | MIT / BSD-style and other licenses bundled with Electron |
| music-metadata | Audio tag / technical metadata parsing | MIT |
| @marsaud/smb2 | SMB2/3 client | MIT |
| lz4js | 115 web API payload decompression | MIT |
| qrcode | 115 QR login image generation | MIT |
| Inter (variable font) | UI typography | SIL Open Font License 1.1 — full text at `src/renderer/assets/fonts/OFL-Inter.txt` |

FFmpeg is not committed to this repository. `npm install` fetches `@ffmpeg-installer/win32-x64` for local builds/tests;
FFmpeg is a separate project under its own license (LGPL/GPL depending on the build). See the package's README and the
FFmpeg project for the exact terms.

Development-only tools: Playwright Core (Apache-2.0), rcedit (MIT), Electron's packaging helpers, NSIS (zlib/libpng license),
and Node.js test runner. They are not part of the distributed application except for the Electron runtime.

## Vendored source

- **115pan-node 0.0.2** — a community, unofficial client for 115 web endpoints, MIT licensed.
  Source: <https://www.npmjs.com/package/115pan-node>. The vendored copy, its modifications and runtime dependencies are
  described in `src/main/vendor/115pan/README-VENDOR.md`.
  It is not an official 115 Open Platform SDK. 115's service and API may change; use your own account and comply with
  115's terms. This project is not affiliated with or endorsed by 115.

## Online metadata providers

The optional "扫描封面歌词" feature queries public catalogues / lyric services (including NetEase Cloud Music public search
and lyric endpoints, QQ Music's public catalogue, the iTunes Search API, and the LRCLIB open lyrics library when configured).
Only search terms and song metadata are sent; audio files are not uploaded. Metadata and artwork remain the property of
their respective owners. Availability and accuracy depend on those public services and may change. This project is not
affiliated with any of these providers.

## Test fixtures and artwork

The app icon and demo covers were created for this project. `scripts/generate-fixtures.py` synthesizes original,
copyright-free test audio and cover art; generated fixtures are not committed. Third-party brand names and logos are used
only for identification/interoperability (FFmpeg, Electron, 115, 飞牛/fnOS, etc.).
