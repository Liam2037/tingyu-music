# 听屿音乐 · Tingyu Music

> 把整座音乐库，摊成一片海。

一款为 **Windows 10 / 11 x64** 打造的桌面音乐播放器：把飞牛音乐、SMB、WebDAV、115 网盘和本地文件夹连成同一座曲库，用 22 列无限海报墙漫游你的全部封面。

[![License: MIT](https://img.shields.io/badge/license-MIT-74e5c3)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%20%2F%2011%20x64-ff6e88)](https://github.com/Liam2037/tingyu-music/releases)
[![Version](https://img.shields.io/badge/version-1.1.12-ffad82)](CHANGELOG.md)

[官网与下载](https://liam2037.github.io/tingyu-downloads/) · [更新记录](CHANGELOG.md) · [第三方声明](THIRD_PARTY_NOTICES.md) · QQ 交流群 **777682935**

![听屿音乐首页：22 列海报墙、透明侧栏与底部播放栏](docs/screenshots/home.webp)

## 功能

### 一面可以漫游的封面墙

- **22 列无限海报墙**：全库确定性洗牌后分到 22 列，每列两页、每页 22 首，整墙固定 **968 个节点**——300 首、1000 首、10000 首都用同一份 DOM。滚到一页结尾时在同一帧换页，下一帧在屏幕外准备好真正的下一页。
- **滚轮缩放 0.30×–1.65×**：最小 0.30× 时 22 列全在画面里，约 330 张封面同时可见并铺满窗口；按住左 / 右键拖动漫游，`Shift + 滚轮` 左右移墙。
- **不闪的封面**：按墙容器大范围预载四周封面；启动时等开场可见封面加载完成再整面墙一次淡入；换页后的新页也会立即补好封面。
- **单击播放 / 双击歌词**：单击播放 / 暂停，双击任意封面立即进入全屏「正在播放」；播放栏 3.6 秒自动淡出、鼠标移到底部再出现；侧栏 8 秒自动收起，暂停恢复。
- 只保留深色界面；侧栏是覆盖在墙上的半透明玻璃，点听屿 Logo 收起 / 展开，不重排滚动列。

![听屿音乐 0.30× 全览与 22 列海报墙](docs/screenshots/zoom.webp)

### NAS、网盘与本地音乐

- **飞牛音乐（fnOS）**、**SMB 2/3**、**WebDAV**、**115 网盘**与**本机文件夹**。
- 115 网盘通过扫码登录，选择网盘里的音乐文件夹即可扫描与播放；同目录的 `.lrc` 歌词可读取。
- **来源管理**：点「添加NAS音乐」或「添加网盘音乐」先进入管理菜单。每行显示来源名称、网络协议、IP / 主机地址与曲目数量，每行右侧可删除，底部可再次添加。
- 删除只移除听屿里的这个来源、曲目索引与封面缓存，**不会删除 NAS、网盘或本地文件夹里的原始音乐文件**。

![NAS 与网盘来源管理](docs/screenshots/sources.webp)

### 搜歌 · 搜封面 · 搜歌词

- **搜歌**：按歌名、专辑或歌手搜索整个曲库，专辑与歌曲同屏呈现。
- **搜封面 / 搜歌词**：侧栏点「扫描封面歌词」，可按缺海报 / 缺歌词筛选，勾选后一键补全。先检查已有资料（飞牛音乐自带歌词、同目录 `.lrc`），再联网匹配缺失的公开封面与歌词。
- 在线匹配只读取公开的封面和歌词信息，**不会上传你的歌曲原文件，也不改动音乐文件**；匹配不准的歌曲会跳过。
- **全屏歌词**：左侧专辑封面、右侧同步歌词；支持已有 LRC 与扫描补全的歌词。

![扫描封面和歌词](docs/screenshots/metadata.webp)

![全屏正在播放与歌词](docs/screenshots/lyrics.webp)

### 播放与曲库

- 支持常见音频：FLAC、WAV、AIFF、ALAC / M4A、MP3、WV、TTA、DSF（DSD）等；需要转码的格式由内置 FFmpeg 流程实时转成渐进式 WAV，支持拖动进度。
- 专辑、艺术家、歌曲、我喜欢的音乐、播放队列、音乐漫游；随机 / 列表播放与播放进度记忆。
- 在线检查更新（Ed25519 签名的 `latest.json`）；**源码仓库不包含更新签名私钥**。

## 下载

当前官方版本：**1.1.12** · Windows 10 / 11 x64 · 约 175.5 MB · 免费

- **官网 / 下载页**：<https://liam2037.github.io/tingyu-downloads/>
- **QQ 交流群**：777682935
- 官网页面源码也在这个仓库里：`website/landing/`（维护时运行 `python website/github_site_build.py` 生成单文件页）。

> 本仓库只公开**代码**，不附带签名私钥、个人配置、真实账号或已打包安装包。想自己分发修改版，请替换 `src/main/update-config.js` 里的更新地址与公钥，并生成你自己的密钥。

## 从源码运行

环境：Windows 10 / 11 x64、Node.js 22+（开发与测试使用 Node 24）、npm。项目使用 Electron 45 + 原生 HTML / CSS / JavaScript，没有前端框架或打包器。

```powershell
npm install       # 安装依赖（含 Electron、FFmpeg 依赖、Playwright Core）
npm start         # 启动桌面应用
```

首次启动后，在侧栏「添加本地音乐」可以直接选择本机文件夹；也可以添加飞牛音乐、SMB、WebDAV 或 115 网盘来源。

## 测试

```powershell
npm install
npm test                    # Node 内置测试：单元 / 集成 / 元数据 / 更新 / 窗口形状
npm run fixtures            # 生成合成测试曲库（需要 Python 3 + numpy + Pillow）
npm run test:ui             # 窗口控制 + UI 稳定性 E2E
```

测试脚本在 `tests/`。`tests/fixtures/` 是生成物（约 120 MB），不提交到仓库；说明见 [tests/README.md](tests/README.md)。

## 构建 Windows 安装包

```powershell
npm install
npm run desktop:build
```

- `resources/bin/ffmpeg.exe` **不提交**：`npm install` 会安装 `@ffmpeg-installer/win32-x64`，构建脚本会自动使用 `node_modules` 里的 ffmpeg；也可以手动复制到 `resources/bin/ffmpeg.exe`。
- 安装包阶段需要 NSIS（`.toolchain/nsis`）与 Windows 自带的 .NET Framework `csc.exe`；可用 `node scripts/fetch-toolchain.mjs nsis` 下载工具链。
- 产物在 `release/`：便携目录 `build/desktop/win-unpacked/` 与 `Tingyu-Music-Setup-<version>.exe`。
- 这只是个人项目的构建脚本，针对 Windows 编写；构建前请按本机环境检查 `scripts/build-desktop.mjs`。

## 项目结构

```
src/
  main/          Electron 主进程：窗口、IPC、来源适配器、媒体服务器、更新器、扫描/元数据
    adapters/    fnos / smb / webdav / 115 / local 适配器
    vendor/      115pan-node（MIT，社区 115 客户端，已内嵌）
  renderer/      原生渲染层：海报墙、播放器、搜索、来源管理、歌词、样式与图标
scripts/         构建安装包、更新清单/签名、测试夹具生成等
packaging/       NSIS 模板与安装启动器
tests/           Node 单元测试、WebDAV/fnOS mock、Playwright E2E
website/         官网源文件（landing/）与单文件构建器
docs/screenshots/ 新官网使用的真实界面截图（测试曲库）
```

## 隐私与安全

- 曲库文件只在你的电脑与 NAS / 网盘之间传输，不经过本项目的中转服务器；没有广告、直播或推荐信息流。
- 来源的账号 / 密码只保存在本机应用数据中；系统加密可用时使用 Electron `safeStorage`，否则仅为本地保存（不要在公共电脑上保存敏感密码）。
- 联网场景：NAS / 网盘连接、可选的封面歌词匹配（不发原文件）、应用内检查更新。没有自建遥测服务。
- 115 接入使用社区非官方的 `115pan-node` 网页接口，并非 115 官方开放平台，可能因接口调整或风控而失效；请使用自己的账号并遵守 115 的服务条款。
- 本项目与 115、飞牛、Electron、FFmpeg、网易云音乐、QQ 音乐、Apple / iTunes 等均无从属或背书关系。

## 已知限制

- 仅提供 Windows 10 / 11 x64 桌面版；没有手机版或 macOS 版。
- 115 网盘接入为社区接口实现，可用性可能变化。
- 封面 / 歌词匹配来自公开目录与第三方服务，可能找不到、匹配不准或暂时不可用；不保证每首歌都有封面或歌词。
- 主题固定为深色；不提供浅色模式与外观切换。
- 测试夹具是原创合成音频；本项目不提供、也不下载任何受版权保护的音乐。

## 参与

- 发现 Bug 或有改进想法：欢迎在 GitHub 提 Issue / PR，或到 QQ 群 **777682935** 交流。
- 提交前请尽量运行相关测试；涉及 UI 的改动请附上 Windows 上的截图或录屏说明。
- 你提交的贡献默认以 MIT License 授权。

## License

本项目源码采用 [MIT License](LICENSE)。第三方组件、字体与 115 客户端源码的许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

官网：<https://liam2037.github.io/tingyu-downloads/> · GitHub：<https://github.com/Liam2037/tingyu-music>
