/*
 * 听屿音乐官网 · 下载配置
 * ------------------------------------------------------------------
 * 页面：https://liam2037.github.io/tingyu-downloads/
 * 仓库：https://github.com/Liam2037/tingyu-downloads
 * 安装包由腾讯云 COS 提供直链（与 app 内检查更新使用同一个安装包、同一份哈希）。
 * 以后发新版：上传新安装包到 COS → 更新这里 version / fileName / fileSizeLabel / sha256 / primary.url
 * 然后运行 promo/github_site_build.py，重新上传 github_site/index.html 与 og-cover.jpg 到 GitHub 仓库根目录。
 */
window.TINGYU_CONFIG = {
  version: "1.1.15",
  fileName: "Tingyu-Music-Setup-1.1.15.exe",
  fileSizeLabel: "110.9 MB",
  sha256: "F6626453861204304165A2507A4D2EE6CED42017C12ADCB09C7840721DEB471E",

  primary: {
    label: "官方直链",
    url: "https://tingyu-music-update-1256742646.cos.ap-guangzhou.myqcloud.com/tingyu/Tingyu-Music-Setup-1.1.15.exe"
  },

  mirror: {
    label: "备用下载",
    // 留空则不显示备用按钮；以后可放其他镜像直链。
    url: ""
  }
};
