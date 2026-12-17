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
  version: "1.1.12",
  fileName: "Tingyu-Music-Setup-1.1.12.exe",
  fileSizeLabel: "175.5 MB",
  sha256: "75A49E1748876D152BF93B8BB10684CA988AC26E960E0C74592A34FB23B97F2E",

  primary: {
    label: "官方直链",
    url: "https://tingyu-music-update-1256742646.cos.ap-guangzhou.myqcloud.com/tingyu/Tingyu-Music-Setup-1.1.12.exe"
  },

  mirror: {
    label: "备用下载",
    // 留空则不显示备用按钮；以后可放其他镜像直链。
    url: ""
  }
};
