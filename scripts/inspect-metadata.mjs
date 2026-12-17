const urls = {
  vlc: 'https://repo1.maven.org/maven2/org/videolan/android/libvlc-all/maven-metadata.xml',
  jcifs: 'https://repo1.maven.org/maven2/eu/agno3/jcifs/jcifs-ng/maven-metadata.xml',
  okhttp: 'https://repo1.maven.org/maven2/com/squareup/okhttp3/okhttp/maven-metadata.xml',
  agp: 'https://dl.google.com/dl/android/maven2/com/android/tools/build/gradle/maven-metadata.xml',
  gradle: 'https://services.gradle.org/versions/current',
  androidRepo: 'https://dl.google.com/android/repository/repository2-3.xml',
  sevenZip: 'https://www.7-zip.org/a/7zr.exe',
  nsis: 'https://api.github.com/repos/electron-userland/electron-builder-binaries/releases/tags/nsis-3.0.4.1',
  jaudiotagger: 'https://repo1.maven.org/maven2/org/jaudiotagger/jaudiotagger/maven-metadata.xml',
  slf4j: 'https://repo1.maven.org/maven2/org/slf4j/slf4j-nop/maven-metadata.xml',
  bcpkix: 'https://repo1.maven.org/maven2/org/bouncycastle/bcpkix-jdk18on/maven-metadata.xml',
};

await Promise.allSettled(
  Object.entries(urls).map(async ([key, url]) => {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': 'tingyu-music-build' } });
      if (key === 'sevenZip') {
        console.log(key, response.status, response.headers.get('content-length'));
        return;
      }
      const text = await response.text();
      if (key === 'androidRepo') {
        const packages = [...text.matchAll(/<remotePackage path="([^"]+)"[\s\S]*?<size>(\d+)<\/size>/g)]
          .filter((match) => /^(build-tools;|platforms;android-3[456]|platform-tools|cmdline-tools;latest)/.test(match[1]))
          .map((match) => `${match[1]}=${match[2]}`);
        console.log(key, response.status, packages.slice(-30).join(', '));
        return;
      }
      if (key === 'nsis') {
        const json = JSON.parse(text);
        console.log(key, response.status, json.tag_name, json.assets?.map((asset) => asset.browser_download_url).join(' | '));
        return;
      }
      console.log(
        key,
        response.status,
        [...text.matchAll(/<(?:latest|release|version)>([^<]+)</g)].slice(0, 6).map((match) => match[1]).join(', '),
        text.length,
      );
    } catch (error) {
      console.log(key, 'ERROR', error.message);
    }
  }),
);
