const urls = {
  vlcLast: 'https://get.videolan.org/vlc/last/win64/',
  vlc321: 'https://get.videolan.org/vlc/3.0.21/win64/vlc-3.0.21-win64.zip',
  vlc3217z: 'https://get.videolan.org/vlc/3.0.21/win64/vlc-3.0.21-win64.7z',
  vlcTencent: 'https://mirrors.cloud.tencent.com/vlc/3.0.21/win64/vlc-3.0.21-win64.zip',
  vlcUstc: 'https://mirrors.ustc.edu.cn/videolan-ftp/vlc/3.0.21/win64/vlc-3.0.21-win64.zip',
  vlcTuna: 'https://mirrors.tuna.tsinghua.edu.cn/videolan-ftp/vlc/3.0.21/win64/vlc-3.0.21-win64.zip',
  mpvNpmSearch: 'https://registry.npmjs.org/-/v1/search?text=mpv%20windows%20binary&size=20',
  ghproxyHua: 'https://gh-proxy.com/https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/20261210/mpv-x86_64-20261210-git-afd386480c.7z',
  ghproxyV6: 'https://ghproxy.cc/https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/20261210/mpv-x86_64-20261210-git-afd386480c.7z',
  ghfastTop: 'https://ghfast.top/https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/20261210/mpv-x86_64-20261210-git-afd386480c.7z',
  mpvNpmmirror: 'https://registry.npmmirror.com/-/binary/mpv/',
};

await Promise.all(Object.entries(urls).map(async ([name, url]) => {
  try {
    const response = await fetch(url, { headers: { Range: 'bytes=0-1023', 'User-Agent': 'Mozilla/5.0' }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
    const type = response.headers.get('content-type') || '';
    if (name === 'vlcLast' || name === 'mpvNpmmirror' || name === 'mpvNpmSearch') {
      const text = await response.text();
      if (name === 'mpvNpmSearch') {
        const json = JSON.parse(text);
        console.log(name, response.status, json.objects.map((o) => `${o.package.name}@${o.package.version}: ${o.package.description || ''}`).join('\n  '));
      } else {
        const links = [...text.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).slice(0, 30);
        console.log(name, response.status, links.join(', '), text.slice(0, 500).replace(/\s+/g, ' ').slice(0, 400));
      }
    } else {
      await response.body?.cancel();
      console.log(name.padEnd(16), response.status, 'len=' + (response.headers.get('content-range') || response.headers.get('content-length')), type, response.url.slice(0, 85));
    }
  } catch (error) {
    console.log(name.padEnd(16), 'ERR', (error.cause?.code || error.cause?.message || error.message || '').slice(0, 70));
  }
}));
