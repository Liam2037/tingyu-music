const targets = {
  mpvGhproxy: 'https://gh-proxy.com/https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/20261210/mpv-x86_64-20261210-git-afd386480c.7z',
  mpvMoeyy: 'https://github.moeyy.xyz/https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/20261210/mpv-x86_64-20261210-git-afd386480c.7z',
  mpvGhllkk: 'https://gh.llkk.cc/https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/20261210/mpv-x86_64-20261210-git-afd386480c.7z',
  mpvGhproxyNet: 'https://ghproxy.net/https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/20261210/mpv-x86_64-20261210-git-afd386480c.7z',
  mpvGithub: 'https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/20261210/mpv-x86_64-20261210-git-afd386480c.7z',
  vlc324: 'https://get.videolan.org/vlc/3.0.24/win64/vlc-3.0.24-win64.zip',
  electronNpm: 'https://npmmirror.com/mirrors/electron/45.7.0/electron-v45.7.0-win32-x64.zip',
  jdkHuawei: 'https://repo.huaweicloud.com/openjdk/17.0.2/openjdk-17.0.2_windows-x64_bin.zip',
  gradleTencent: 'https://mirrors.cloud.tencent.com/gradle/gradle-8.14.3-bin.zip',
};

await Promise.all(Object.entries(targets).map(async ([name, url]) => {
  const ctrl = new AbortController();
  try {
    const started = Date.now();
    const response = await fetch(url, { headers: { Range: 'bytes=0-2097151', 'User-Agent': 'Mozilla/5.0' }, redirect: 'follow', signal: ctrl.signal });
    let bytes = 0;
    const reader = response.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (Date.now() - started > 6000) { ctrl.abort(); break; }
    }
    const sec = (Date.now() - started) / 1000;
    console.log(name.padEnd(20), response.status, String(bytes).padStart(8), `${(bytes / 1024 / sec).toFixed(0)} KB/s`, response.url.slice(0, 70));
  } catch (error) {
    console.log(name.padEnd(20), 'ERR/STOP', (error.cause?.code || error.message || '').slice(0, 60));
  }
}));
