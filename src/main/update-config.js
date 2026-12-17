'use strict';

// Windows 在线更新配置（改完后需要重新构建安装包才会生效）。
//
// 1. UPDATE_FEED_URL：指向你的静态更新清单 latest.json 的 HTTPS 地址，
//    例如 https://dl.example.com/tingyu/latest.json 。留空表示不启用在线更新。
//    清单和安装包可以放在任意静态文件服务 / 对象存储 + CDN 上，不需要后端。
// 2. UPDATE_PUBLIC_KEY：Ed25519 公钥（Base64，SPKI DER）。填写后客户端会强制
//    校验 latest.json 的签名；留空则只依赖 HTTPS + SHA-256 完整性校验。
//    生成方法见 docs/UPDATE-GUIDE.md（scripts/update-keygen.mjs）。
//
// 下面的环境变量只用于本地自动化测试时临时覆盖配置，正式发布请直接改常量。

const UPDATE_FEED_URL = 'https://tingyu-music-update-1256742646.cos.ap-guangzhou.myqcloud.com/tingyu/latest.json';
const UPDATE_PUBLIC_KEY = 'MCowBQYDK2VwAyEAgtg0VUCmw/E/hPVRBv1iXCWumXh9xX8tIalzZ5Y8/Y0=';

module.exports = {
  feedUrl: process.env.ARIA_UPDATE_FEED_URL || UPDATE_FEED_URL,
  publicKey: process.env.ARIA_UPDATE_PUBLIC_KEY || UPDATE_PUBLIC_KEY,
};
