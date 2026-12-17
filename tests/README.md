# Tests

- `unit/` — Node built-in test runner. Runs with `npm test` (no fixtures required for most suites).
- `helpers/` — local WebDAV / fnOS mock servers used by integration and e2e tests.
- `e2e/` — Playwright-driven Electron UI checks. They expect the app to be started with a temporary profile and may be
  Windows-specific.

## Synthetic fixtures

`tests/fixtures/` is **generated**, not committed. It contains an original synthetic demo music library (FLAC/WAV/MP3/AIFF/ALAC/WV/TTA/DSF)
and generated covers. Create it after `npm install` with:

```powershell
npm run fixtures
```

That runs `scripts/generate-fixtures.py`; it needs Python 3 with `numpy` and `Pillow`, and it uses the FFmpeg binary from
`node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe` (or `resources/bin/ffmpeg.exe` if you put one there).

The fixture generator is intentionally deterministic: the files are original synthesized audio and artwork, not third-party music.
