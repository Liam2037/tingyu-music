const targets = {
  electronNpmmirror: 'https://npmmirror.com/mirrors/electron/45.7.0/electron-v45.7.0-win32-x64.zip',
  electronNpmmirror2: 'https://registry.npmmirror.com/-/binary/electron/45.7.0/electron-v45.7.0-win32-x64.zip',
  mpvGhproxy: 'https://ghfast.top/https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/20261210/mpv-x86_64-20261210-git-afd386480c.7z',
  mpvGhproxyNet: 'https://ghproxy.net/https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/20261210/mpv-x86_64-20261210-git-afd386480c.7z',
  mpvSourceforge: 'https://sourceforge.net/projects/mpv-player-windows/files/64bit/mpv-x86_64-20261210-git-afd386480c.7z/download',
  mpvDownloadSourceforge: 'https://downloads.sourceforge.net/project/mpv-player-windows/64bit/mpv-x86_64-20261210-git-afd386480c.7z',
  nsisNpmmirror: 'https://registry.npmmirror.com/-/binary/electron-builder-binaries/nsis-3.0.4.1/nsis-3.0.4.1.7z',
  nsisGhproxy: 'https://ghfast.top/https://github.com/electron-userland/electron-builder-binaries/releases/download/nsis-3.0.4.1/nsis-3.0.4.1.7z',
  jdkTuna: 'https://mirrors.tuna.tsinghua.edu.cn/Adoptium/17/jdk/x64/windows/OpenJDK17U-jdk_x64_windows_hotspot_17.0.21.1_2.zip',
  jdkAliyun: 'https://mirrors.aliyun.com/adoptium/17/jdk/x64/windows/OpenJDK17U-jdk_x64_windows_hotspot_17.0.21.1_2.zip',
  jdkHuawei: 'https://repo.huaweicloud.com/openjdk/17.0.2/openjdk-17.0.2_windows-x64_bin.zip',
  jdkGoogle: 'https://dl.google.com/android/repository/jdk-17.0.12_windows-x64.zip',
  jdkMicrosoft: 'https://aka.ms/download-jdk/microsoft-jdk-17.0.15-windows-x64.zip',
  gradleOfficial: 'https://services.gradle.org/distributions/gradle-8.14.3-bin.zip',
  gradleTencent: 'https://mirrors.cloud.tencent.com/gradle/gradle-8.14.3-bin.zip',
  gradleAliyun: 'https://mirrors.aliyun.com/macports/distfiles/gradle/gradle-8.14.3-bin.zip',
  androidCmdline: 'https://dl.google.com/android/repository/commandlinetools-win-13114758_latest.zip',
  androidPlatformTools: 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip',
  sevenZip: 'https://www.7-zip.org/a/7zr.exe',
};

await Promise.all(Object.entries(targets).map(async ([name, url]) => {
  const started = Date.now();
  try {
    const response = await fetch(url, {
      headers: { Range: 'bytes=0-1023', 'User-Agent': 'Mozilla/5.0' },
      redirect: 'follow',
      signal: AbortSignal.timeout(25000),
    });
    const body = await response.arrayBuffer();
    console.log(name.padEnd(26), response.status, 'len=' + (response.headers.get('content-range') || response.headers.get('content-length') || body.byteLength), 'ms=' + (Date.now() - started), response.url.slice(0, 95));
  } catch (error) {
    console.log(name.padEnd(26), 'ERR', (error.cause?.code || error.cause?.message || error.message || '').slice(0, 90), 'ms=' + (Date.now() - started));
  }
}));
