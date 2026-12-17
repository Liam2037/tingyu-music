# resources/bin

The Windows build uses an FFmpeg binary for formats Chromium cannot decode directly (DSD/DSF, APE, ALAC, etc.).

The binary is **not committed to this repository** to keep the source checkout small. `npm install` installs the optional
`@ffmpeg-installer/win32-x64` dev dependency, and the build script / fixture generator automatically use:

`node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe`

You can also copy that file to `resources/bin/ffmpeg.exe` manually. FFmpeg is distributed under its own license
(see the `@ffmpeg-installer/win32-x64` package and FFmpeg's license); it is not covered by this project's MIT license.
