# 听屿音乐 · Tingyu Music

> **把整座音乐库，摊成一片海。**

听屿音乐是一款为 **Windows 10 / 11 x64** 打造的桌面音乐播放器。它不卖在线曲库，也不要求你把歌上传到某个云：它把你已经拥有的音乐——飞牛音乐、SMB 共享、WebDAV、115 网盘、本机文件夹——连成同一座音乐岛，然后用一面会滚动的 **22 列无限海报墙** 把整个曲库摊开给你看。

[![License: MIT](https://img.shields.io/badge/license-MIT-74e5c3)](LICENSE)
[![Platform: Windows](https://img.shields.io/badge/platform-Windows%2010%20%2F%2011%20x64-ff6e88)](https://github.com/Liam2037/tingyu-music)
[![Version: 1.1.15](https://img.shields.io/badge/version-1.1.15-ffad82)](CHANGELOG.md)
[![Open Source](https://img.shields.io/badge/source-open%20on%20GitHub-111827?logo=github)](https://github.com/Liam2037/tingyu-music)

**项目官网：** <https://liam2037.github.io/tingyu-music/>  
**下载安装：** [GitHub Releases · v1.1.15](https://github.com/Liam2037/tingyu-music/releases/tag/v1.1.15) · [官网下载页](https://liam2037.github.io/tingyu-downloads/)  
**QQ 交流群：** **777682935**  
**当前源码版本：** 1.1.15 · MIT License

![听屿音乐首页：透明侧栏、22 列海报墙与底部播放栏](docs/screenshots/home.webp)

---

## 这是什么？

如果只用一句话介绍：**听屿音乐是一间属于你自己的、会动的唱片店。**

它适合这样的人：音乐收藏在家里的 NAS 上，或者散落在 115 网盘和几个本地文件夹里；不想为了“在电脑上好好听歌”再注册一个音乐平台会员；喜欢专辑封面，喜欢一张一张翻看，也喜欢双击一张封面，就进入全屏歌词。

听屿做的事可以分成三条主线：

1. **把自己的音乐全部接进来。** 支持飞牛音乐（fnOS）、SMB 2/3、WebDAV、115 网盘和本机文件夹；NAS 来源还支持“远程访问”的地址。所有来源都由你自己填写、自己管理、自己删除。
2. **把“找歌、听歌”做得像漫游。** 主页是一面 22 列的封面墙，上下列反向缓慢滚动；你可以拖动、缩放、搜索，单击播放，双击封面进入全屏歌词。缺封面、缺歌词时，可以扫描补全。
3. **不打扰。** 没有广告、没有直播、没有推荐信息流；界面只有深色；播放栏和侧栏会在该安静的时候自动收起。你的音乐文件不会因为“扫描封面歌词”而被上传。

这是一款 **Windows 桌面程序**（Electron + 原生 HTML / CSS / JavaScript）。它不做手机版、不做 macOS 版；目前也不提供在线曲库或电台。

### 一句话看懂它和在线音乐平台的区别

| | 听屿音乐 | 典型在线音乐播放器 |
|---|---|---|
| 曲库从哪里来 | **你的** NAS、网盘、本地文件夹 | 平台自己的在线曲库 |
| 要不要开会员 | 免费，源码 MIT 开源 | 常见会员 / 超清音质付费 |
| 歌和文件在哪里 | 在你自己设备上 | 在平台服务器上 |
| 广告 / 直播 / 信息流 | 无 | 视平台而定 |
| 封面和歌词 | 已有资料 + 可选的公开目录匹配 | 平台提供 |
| 操作系统 | Windows 10 / 11 x64 | 多平台或仅移动端 |
| 账号体系 | 没有“听屿账号”；你在本机添加自己的来源 | 平台账号 |

---

## 一眼看懂：主要功能

| 模块 | 能做什么 |
|---|---|
| **22 列无限海报墙** | 300 / 1000 / 10000 首都在同一面墙；固定 968 个节点；滚轮 0.30×–1.65× 缩放；左右方向拖动漫游 |
| **NAS / 网盘 / 本地来源** | 飞牛音乐、SMB 2/3、WebDAV、115 网盘、本机文件夹；NAS 还可填写远程地址 |
| **来源管理** | 已添加来源、协议、IP / 主机、曲数一目了然；每行可删除；删完可加回来；**不删原始文件** |
| **搜歌** | 按歌名、专辑、歌手搜索整个曲库；相关专辑和歌曲列表同屏 |
| **搜封面 / 搜歌词** | 「扫描封面歌词」：按缺海报 / 缺歌词筛选；先查已有资料，再在线匹配；可随时停止，已补全的保留 |
| **全屏歌词** | 双击任意封面进入全屏「正在播放」；专辑封面在左、同步歌词在右 |
| **播放** | 常见无损 / 有损格式；FLAC / WAV / AIFF / WV / TTA / DSF 等；FFmpeg 辅助转码；支持进度拖动 |
| **桌面体验** | Windows 11 Mica 透出桌面；深色半透明悬浮侧栏；播放栏 3.6 秒自动淡出、底部唤出；侧栏 8 秒自动收起 |
| **更新** | 侧栏「检查更新」：Ed25519 清单签名 + SHA-256 校验 |
| **隐私** | 无自建遥测 / 广告 SDK；音频直连来源；扫描只读取公开封面歌词信息、不传原文件 |

---

## 截图与界面

以下是听屿音乐 **1.1.15** 的真实界面（测试曲库为合成数据；深色界面自 1.1.11 保持，1.1.12–1.1.15 主要是换页、性能、内存与窗口白角修复，截图基于 1.1.11 界面）。

| 首页：一面可以漫游的封面墙 | 缩到最小：22 列全览，约 330 张封面 |
|---|---|
| ![首页](docs/screenshots/home.webp) | ![0.30× 全览](docs/screenshots/zoom.webp) |

| NAS / 网盘来源管理 | 搜歌：专辑与歌曲同屏 |
|---|---|
| ![来源管理](docs/screenshots/sources.webp) | ![搜歌](docs/screenshots/search.webp) |

| 扫描封面和歌词 | 全屏正在播放 / 歌词 |
|---|---|
| ![扫描封面和歌词](docs/screenshots/metadata.webp) | ![全屏歌词](docs/screenshots/lyrics.webp) |

截图素材也用于新版官网首屏（无侧栏的 22 列海报墙 `docs/screenshots/wall.webp` 作为背景）；首页截图左侧的「听屿」导航就是覆盖在墙上的透明悬浮侧栏。

### 怎样使用首页（第一次打开的人看这里）

1. 第一次打开是深色的海报墙首页，左侧是「听屿」悬浮侧栏。
2. 在侧栏点 **「添加本地音乐」**，直接选电脑上的音乐文件夹；或者点 **「添加NAS音乐」 /「添加网盘音乐」** 添加 NAS / 115 网盘。
3. 选好文件夹后，听屿会扫描曲库；曲目、专辑、艺术家都会出现在侧栏导航里，主页的封面墙也会自动铺满。
4. 在首页：**滚轮**上下缩放；**按住左键或右键拖动**漫游整面墙；**Shift + 滚轮**横向移动；**单击**封面播放 / 暂停。
5. **双击任意封面**：立即进入全屏正在播放 / 歌词页（即使网络音频还在加载，也先切页）。
6. 搜索框在侧栏 Logo 下面；也可以按 **`Ctrl + K`** 直接聚焦搜索。
7. 缺封面 / 歌词：侧栏点 **「扫描封面歌词」**。
8. 添加过的 NAS / 网盘来源想移除：点侧栏 **「添加NAS音乐」/「添加网盘音乐」**，在来源管理菜单里每行右侧点 **删除**。

---

## 功能详解

### 1. 22 列无限海报墙

![0.30× 全览](docs/screenshots/zoom.webp)

海报墙不是“无限滚动列表”，而是一面会自己呼吸的墙：

- **22 列**纵向「封面列车」，相邻列上下方向交替；每一列内部保持线性滚动。
- **固定节点数**：每列保留两页、每页 22 首，整墙固定 **968 个封面节点**（22 × 2 × 22）。曲库从 300 首增长到 10000 首，DOM 里仍然是这 968 个节点，不会拖垮页面。
- **循环换页**：1.1.13 起由单个 `requestAnimationFrame` 主循环计算相位；到边界时在**同一帧**里交换两页并写入新位移，换页前约 15 秒用 `requestIdleCallback` 在屏幕外预建下一页并加载/解码封面。不会看到“突然一跳”或某列闪错封面；1.1.14 更新为 320px 缩略图与更轻的卡片 DOM。
- **全库覆盖**：全库先做确定性洗牌，再均匀分到 22 列；小曲库使用等间距窗口。所有歌曲都会在不同页面里轮到，300 / 800 / 1000 / 10000 首都通过覆盖测试。
- **缩放**：滚轮在 **0.30×–1.65×** 之间调整；默认约 0.92×，最小 0.30× 时 22 列全在画面里、约 **330 张封面**同时可见，并且仍然铺满窗口不露黑边。
- **拖动**：左键 / 右键按住拖动，可以上下左右漫游；拖超过 5px 不会误触播放。窗口大小变化时暂停滚动，结束后继续。
- **预载**：以墙容器为观察范围，提前在四周预载封面（水平约 1400px、垂直约 900px）；所以拖到边缘、缩到最小，不会出现等了半天才补图的空白。
- **启动揭幕**：首次进入主页会先等开场可见的封面加载好，整面墙一次淡入（最多等 1.5 秒兜底），而不是逐张从占位图闪成照片。
- **性能取舍**：去掉了每张封面里重复的模糊光斑、混合滤镜等重装饰；窗口 resize 时取消 `will-change` 强层并暂停动画。这是“缩放和改窗口大小不再有残影、不卡”的关键之一。

**极限值**：墙上全部封面都由本地缓存的图片水合；没有封面的歌曲保留渐变占位图（不是加载失败）。封面水合与页面换页的回归检查见 `tests/` 相关脚本。

### 2. 音乐来源与来源管理

![NAS 与网盘来源管理](docs/screenshots/sources.webp)

侧栏的「添加NAS音乐」和「添加网盘音乐」不是直接弹登录表单，而是先打开 **来源管理**：

- **每行显示**：来源名称、网络类型（飞牛音乐 / SMB 共享 / WebDAV / 115 网盘）、IP / 主机地址（SMB 同时带共享名）、该来源的曲目数。
- **每行右侧「删除」**：点击先出现确认提示；确认后只移除听屿里的这个来源、曲目索引和封面缓存。**不会删除 NAS、网盘或本地文件夹里的原始音乐文件。**
- **随时再添加**：菜单底部一直有「添加 NAS音乐 / 添加网盘音乐」。
- **115 网盘**也有同样的管理列表（显示「115 网盘 · 已登录」与曲数），也支持删除后重新扫码 / 选择文件夹。

支持的来源：

| 来源 | 说明 |
|---|---|
| **飞牛音乐（fnOS）** | 登录飞牛 OS 后直接读现有飞牛音乐资料库；歌曲、专辑、艺术家、封面、采样率/位深；NAS 也支持切换到「远程访问 · 外出」并填写 VPN / HTTPS 地址 |
| **SMB 2/3** | 填写主机、端口、共享名、用户名、密码；基于 `@marsaud/smb2` |
| **WebDAV** | 填写服务地址、用户名、密码；支持局域网和 HTTPS 远程地址 |
| **115 网盘** | 扫码登录；选择网盘里的文件夹；由听屿的本地媒体服务读取 115 原始文件流，支持 Range 进度拖动；同目录 `.lrc` 可读 |
| **本机文件夹** | 用系统文件夹选择框添加；可使用系统盘、移动硬盘或挂载的网络盘 |

> 115 接入使用社区非官方客户端 `115pan-node`（MIT，源码在 `src/main/vendor/115pan`），不是 115 官方开放平台，可能因接口、登录过期或风控而失效。请使用自己的账号并遵守 115 的服务条款。  
> 删除来源的确认框明确写着不会删除原文件；这是设计保证，不是提示文案而已。

### 3. 搜歌

![搜歌](docs/screenshots/search.webp)

- 搜索范围：**歌名、专辑、歌手**；也可以搜合集相关文本。
- 输入后显示 **相关专辑** 与 **匹配歌曲** 两部分；专辑卡片可直接点开，歌曲列表显示音质标记（无损 / Hi-Res 等）、时长、喜欢按钮等。
- 结果上方有「播放全部」「随机播放」；可以用键盘回车触发搜索，`Esc` 清空搜索。
- 搜索框始终在侧栏 Logo 下方，点击或 `Ctrl + K` 聚焦；搜索时保留侧栏，不会离开你的音乐岛。

### 4. 搜封面 · 搜歌词

![扫描封面和歌词](docs/screenshots/metadata.webp)

- 侧栏点 **「扫描封面歌词」** 打开弹窗。听屿先找出缺封面 / 缺歌词的曲目，并显示数量。
- 支持按 **全部 / 缺海报 / 缺歌词** 筛选，**全选 / 逐首勾选**；点「开始扫描」后逐首处理，进度和计数实时显示，可随时取消；已经补全的保留。
- **匹配顺序**：先检查已有资料（飞牛音乐自带歌词、歌曲同目录的 `.lrc`），再通过公开目录 / 歌词服务匹配缺失的封面与歌词。
- **不会**上传你的歌曲原文件，也**不会**改动音乐文件；只读取 / 保存公开的封面、歌词信息到听屿自己的缓存目录。
- 匹配不准的歌会自动跳过；如果仍缺，结果页会明确告诉还缺多少张封面、多少首歌词，可以稍后再扫描。
- 在线匹配来源都是可选的公开接口（包含 NetEase Cloud Music 公开搜索/歌词、QQ 音乐公开目录、iTunes Search API、LRCLIB 开放歌词库等；具体可用性取决于网络与这些服务的变化）。听屿与这些服务没有隶属关系。

### 5. 全屏歌词与播放

![全屏歌词](docs/screenshots/lyrics.webp)

- 双击封面立即进入全屏「正在播放」：左侧大封面、歌曲信息、进度与播放控制；右侧同步歌词。
- 好歌词优先：飞牛音乐自带、同目录 `.lrc`、以及扫描补全的歌词都会用上；当前行高亮，随播放滚动。
- 全屏页背景会取封面主色做柔和渐变；按 `Esc` 或左上角返回按钮回到海报墙。
- 播放栏（首页底部）：**3.6 秒**自动淡出，鼠标移到窗口底部再出现；显示当前歌曲、迷你封面、播放/暂停、上一首/下一首、进度、音量、播放队列、喜欢等。
- 侧栏：**8 秒**不操作自动收起；暂停 / 点击唤醒恢复。也可以点听屿 Logo 手动收起 / 展开。
- 键盘：`Space` 播放/暂停（当焦点不在输入框或按钮上）；`Alt + ←/→` 后退 / 前进 5 秒；`Ctrl + K` 搜索；`Esc` 关闭当前弹窗 / 清空搜索。
- 歌曲列表、专辑、艺术家、我喜欢的音乐、播放队列、音乐漫游（随机漫游全部曲库，列表循环）等常规曲库浏览都在侧栏和对应页面里。

**音频格式识别**（`src/main/formats.js` 可查看完整表）：

- 无损：FLAC、ALAC、WAV、AIFF、APE、WavPack（WV）、DSF / DFF / DSD、TTA、TAK、CAF。
- 有损：MP3、AAC、M4A、M4B、OGG / Opus、WMA、AC3、DTS、MPC 等。
- 实际能否直接出声取决于 Chromium 支持的编解码器以及 FFmpeg（`@ffmpeg-installer/win32-x64` 的 ffmpeg）的能力；需要转码的格式由听屿的本地媒体服务器按需转码 / 缓存后提供 Range 流。WiFi 播放、暂停、拖动进度、状态显示都由播放器统一处理。

### 6. 桌面体验、外观与更新

- **只保留深色**：1.1.11 起删除了外观切换按钮和浅色主题逻辑，1.1.14 清理了残留的浅色主题 CSS 与旧资源；没有“切换颜色”的入口。深色玻璃、Mica（Windows 11 22H2+）与深色播放栏就是唯一外观。Windows 10 或非 Mica 环境使用内置的深色缎面背景。1.1.15 起 Mica 背景铺满整个矩形窗口，不再裁圆角，四个白角消失。
- **透明悬浮侧栏**：首页时侧栏覆盖在封面墙上，半透明深色玻璃；收起 / 展开只做 transform + opacity，不改变墙宽，不重排滚动列。
- **原生 Windows 标题栏按钮**：使用 Window Controls Overlay，最小化 / 最大化 / 关闭由系统绘制；窗口最小 720×540。
- **检查更新**：侧栏底部「检查更新」从官网清单获取最新版本；清单使用 Ed25519 签名并做 SHA-256 校验，安装包地址和签名公钥在 `src/main/update-config.js`。仓库里**不包含**私钥。
- **QQ 群**：侧栏底部 QQ 群 **777682935**，点击尝试调起 QQ 群名片；失败则提示复制群号。官网首页同样有 QQ 群卡片。

---

## 典型使用流程

> 下面以一个“歌都在家里的飞牛 NAS 上”的用户为例。

1. **安装**：从 [GitHub Release](https://github.com/Liam2037/tingyu-music/releases/tag/v1.1.15) 或官网下载 `Tingyu-Music-Setup-1.1.15.exe`（约 110.9 MB），安装到当前用户目录。
2. **添加 NAS**：打开侧栏 →「添加NAS音乐」→ 添加来源 → 选「飞牛音乐」→ 填地址 / 账号 / 密码 → 测试并保存 → 选要扫描的文件夹。
3. **等到封面墙亮起来**：扫描完成后首页就是 22 列海报墙；左上角侧栏可以随时收起。
4. **滚一滚、缩一缩**：滚轮往下缩到 0.30×，看全 22 列；拖到边缘看别的列；再放大看某张封面。
5. **搜一首歌**：点搜索框或 `Ctrl + K`，输入歌名 / 歌手 / 专辑；点一首播放，或「播放全部」。
6. **缺封面 / 歌词**：点侧栏「扫描封面歌词」→ 勾选 → 开始扫描 → 完成后回到全屏播放页看歌词。
7. **双击封面**：进入全屏正在播放 / 歌词页；`Esc` 回到墙。
8. **不想要这个来源了**：侧栏「添加NAS音乐」→ 找到该来源 → 删除 → 确认；听屿里的歌曲和封面索引被移除，NAS 原文件不动。以后可以再添加。
9. **加了 115 网盘**：「添加网盘音乐」→ 扫码登录 → 选网盘里的音乐文件夹 → 像 NAS 一样扫描播放；网盘来源同样可以删除 / 再添加。
10. **换电脑或更新**：在侧栏点「检查更新」；不用重新“开会员”。

一个更简短的本地体验方式：**不接 NAS 也行**——侧栏「添加本地音乐」，选一个电脑上的音乐文件夹，同样能看墙、搜歌、补封面歌词。

---

## 适合谁？

- 有 NAS（尤其是飞牛 OS）并希望“电脑上也能有一个顺手的播放器”的人。
- 音乐分散在多个来源（NAS / WebDAV / SMB / 115 / 本地）且想统一浏览的人。
- 很在意专辑封面、歌词，以及桌面音乐软件“质感”的人。
- 喜欢把音乐文件掌握在自己手里，不喜欢平台版权变动 / 会员限制的人。
- 愿意看源码、自己构建、自己改一点东西的开发者。

**不太适合**：

- 只想在线听平台曲库、需要海量华语流行新歌的人（听屿没有自己的曲库）。
- 需要手机客户端或 macOS 版的人（当前仅 Windows x64）。
- 不支持或不愿意使用命令行 / 配置来源的人（虽然日常使用不需要命令行，但首次构建和测试需要 Node 环境）。

---

## 技术架构

### 一张图

```mermaid
flowchart LR
  subgraph Renderer["渲染层 · src/renderer（原生 HTML/CSS/JS）"]
    UI["app.js · 页面/搜索/弹窗/歌词"]
    Wall["covers.js · 海报墙封面水合"]
    Player["player.js · 播放/队列/歌词同步"]
    Bridge["bridge.js · AriaHost API"]
  end

  subgraph Main["主进程 · src/main（Electron / Node）"]
    IPC["main.js · BrowserWindow + IPC"]
    Store["config-store.js · 本机曲库/设置/加密凭据"]
    Lib["library.js · 扫描/同步/来源测试"]
    Media["media-server.js · 127.0.0.1 随机端口 Range 流"]
    Meta["metadata-fill.js · 封面歌词匹配"]
    Upd["updater.js / update-manifest.js · 签名更新"]
    Discover["discovery.js · 局域网发现"]
    Adapters["来源适配器 · adapters/"]
  end

  subgraph Sources["你的音乐来源"]
    FNOS["飞牛音乐 fnOS"]
    SMB["SMB 2/3"]
    DAV["WebDAV"]
    P115["115 网盘"]
    LOCAL["本机文件夹"]
  end

  UI <--> Bridge
  Wall <--> Bridge
  Player <--> Bridge
  Bridge <-->|"contextBridge / ipcRenderer.invoke"| IPC
  IPC --> Store
  IPC --> Lib
  IPC --> Media
  IPC --> Meta
  IPC --> Upd
  IPC --> Discover
  Lib --> Adapters
  Adapters --> FNOS
  Adapters --> SMB
  Adapters --> DAV
  Adapters --> P115
  Adapters --> LOCAL
  Media -->|"HTTP Range / 转码缓存"| Player
  Store -->|"aria-library.json · covers/ · lyrics/"| IPC
```

```
渲染层（Chromium） ──contextBridge──▶ 主进程（Node/Electron）
                                          │
        ┌─────────────────────────────────┼───────────────────────────────┐
        ▼                                 ▼                               ▼
 来源适配器 fnos/smb/webdav/115/local   config-store（本机 JSON+缓存）   metadata-fill / updater
        │
        ▼
 NAS / WebDAV / 共享盘 / 115 / 本机
```

### 关键模块

| 路径 | 负责什么 |
|---|---|
| `src/main/main.js` | 创建窗口、注册 `aria:invoke` IPC、加载来源 / 媒体 / 元数据 / 更新模块、系统集成 |
| `src/main/preload.js` + `src/renderer/js/bridge.js` | 用 `contextBridge` 暴露受限的 `window.__ariaDesktop.invoke`；渲染层通过 `AriaHost.invoke(method, params)` 调用 |
| `src/main/config-store.js` | 本机 `aria-library.json`、封面与歌词缓存；`SecretBox` 封装密码 / 令牌（Electron `safeStorage`，不可用时仅本地保存） |
| `src/main/library.js` | 曲库扫描、同步、来源测试、文件夹浏览、曲目增删 |
| `src/main/adapters/` | `fnos-adapter.js`、`smb-adapter.js`、`webdav-adapter.js`、`cloud115-adapter.js`、`local-adapter.js`，统一输出曲目与目录 |
| `src/main/media-server.js` | 本地 HTTP 媒体服务器（`127.0.0.1` 随机端口 + token 路径）；原始文件 Range 流；需要转码时的缓存 |
| `src/main/metadata-fill.js` | 封面 / 歌词搜索与下载匹配；先已有，后在线；可取消 |
| `src/main/updater.js` + `update-manifest.js` | 获取 `latest.json`、Ed25519 验签、SHA-256 校验、下载、覆盖安装 |
| `src/main/discovery.js` | 局域网发现飞牛设备 |
| `src/renderer/js/app.js` | 页面渲染、搜索、来源管理、扫描弹窗、全屏播放 / 歌词等大部分 UI 逻辑 |
| `src/renderer/js/covers.js` | 封面懒加载 + 墙容器 IntersectionObserver 预载 + 缓存 |
| `src/renderer/js/player.js` | 播放队列、当前曲目、播放 / 暂停 / 进度 / 音量 / 歌词同步 |
| `src/renderer/css/app.css` | 设计系统、布局、海报墙、响应式、深浅变量（现在只使用深色） |
| `src/main/vendor/115pan/` | 内嵌的社区 115 客户端（MIT；见其 README-VENDOR） |

### 为什么海报墙要这么复杂？

如果按普通列表渲染 300 首、1000 首封面，首屏会创建大量 DOM / 图片节点，滚动、缩放和换页都会变慢；如果每列只用 `animation` 一直滚，滚到一页结束时又需要换歌曲，否则曲库不会全部出现。

听屿的做法：

1. 先对全库做确定性洗牌，让每个位置稳定、歌曲分布均匀；
2. 每列只保留 **两页 × 22 首**；由单个 `requestAnimationFrame` 主循环计算相位并写入 transform（不再用 CSS animation）；
3. 到点前约 15 秒用 `requestIdleCallback` 在屏幕外预建下一页并加载/解码封面；同持续时间的列把起始相位错开约 0.35 秒；
4. 到边界时在**同一个 rAF 帧**里交换两页并写入新位移，页面与位移在同一次提交里更新；1.1.14 改用 320px 缩略图与更轻的卡片 DOM；1.1.15 修复窗口四个白角；
5. 新页立即做封面水合；墙容器提前预载四周图片；缩放与拖拽只改变整个墙面的 transform，而不重排 DOM。

详见：`src/renderer/js/app.js` 中 `posterWallShuffle` / `wallColumnQueues` / `advanceWallPage` / `applyWallView` 等函数，以及 `src/renderer/js/covers.js`。  
（代码中的注释也解释了每次换页、预载和 resize 时为什么这样做。）

---

## 数据存在哪里？

在 Windows 上，听屿的用户数据目录名为 **`%APPDATA%\Aria Music`**（这是为兼容旧版本保留的历史目录名；应用显示名已是「听屿音乐」）。可用 `ARIA_USER_DATA_DIR` 环境变量重定向（测试时也用它创建隔离 profile）。

主要文件：

| 路径（相对用户数据目录） | 内容 |
|---|---|
| `aria-library.json` | 来源列表、曲目索引、专辑/艺术家、收藏、设置等 |
| `covers/` | 封面缓存（扫描 / 本地提取） |
| `lyrics/` | 歌词缓存 |
| `logs/` | 主进程日志（不记录请求参数 / 密码） |
| `updates/` | 更新下载缓存 |
| `transcode-cache/` | 需要转码时的本地缓存 |

**删除一个来源**：只从 `aria-library.json` 与该来源的曲目 / 对应封面缓存里移除，不会碰来源端的文件，也不会删除其他来源的歌曲。  
**重置一切**：退出听屿后备份 / 删除该用户数据目录（这当然也会删掉你添加的来源配置）。

### 隐私与网络

- 没有任何“听屿账号”或自建云端；应用没有广告 / 直播 / 推荐流。
- NAS、SMB、WebDAV、115 的地址与账号只存在本机。`SecretBox` 优先用 Electron `safeStorage` 做系统级加密；系统不可用时只以 base64 保存在本机（README 的目的就是说明这一点：重要密码请自己权衡）。
- 需要联网的场景：
  - 连接你的 NAS / 网盘；
  - 可选的「扫描封面歌词」：向公开目录 / 歌词服务发送歌名等查询信息，**不上传歌曲音频原文件**；
  - 应用内「检查更新」：请求 `src/main/update-config.js` 中的更新地址（默认指向项目维护者的 COS；如果你 fork，请替换成你自己的地址与公钥）；
  - 局域网发现设备。
- 更新的私钥只保存在项目维护者手里；仓库中仅有公钥。`secrets/` 永远不会提交。
- 源代码里没有统计 / 遥测 SDK；在线封面歌词服务与更新托管是第三方 / 维护者自建静态对象存储。

---

## 下载安装

不想自己构建的话，可以直接下载官方 Windows 安装包体验：

- **GitHub Releases**：[听屿音乐 v1.1.15 · Windows 免费版](https://github.com/Liam2037/tingyu-music/releases/tag/v1.1.15) → 附件 `Tingyu-Music-Setup-1.1.15.exe`（116,298,240 字节 / 110.9 MB）
- **项目官网（GitHub Pages）**：<https://liam2037.github.io/tingyu-music/>
- **原官网 / 下载页**：<https://liam2037.github.io/tingyu-downloads/>（内容相同）
- **SHA-256**：`F6626453861204304165A2507A4D2EE6CED42017C12ADCB09C7840721DEB471E`
- **系统要求**：Windows 10 / 11 x64；当前版本 1.1.15；免费下载，源码 MIT 开源。安装包与官网直链内容相同；应用内「检查更新」另有 Ed25519 签名清单校验。

> 官网的单文件首页 `index.html` 也存放在本仓库根目录（并启用 GitHub Pages 从 `main` 根目录发布）；官网源文件在 `website/landing/`。`index.html` 中脚本、样式、字体与图片均已内嵌。

---

## 从源码运行

### 环境

- Windows 10 / 11 x64
- Node.js 22+（开发与测试环境使用 Node 24）；npm
- 开发 / 测试需要 PowerShell 或等价终端。Python + numpy + Pillow 仅用于生成合成测试夹具。

### 启动

```powershell
npm install
npm start
```

`npm install` 会安装 Electron 45、`music-metadata`、`@marsaud/smb2`、`lz4js`、`qrcode` 以及开发依赖（Electron、Playwright Core、rcedit、`@ffmpeg-installer/win32-x64` 等）。

> Electron 在本机安装后即可运行；如果 `npm install` 没有下载 Electron 二进制（例如镜像问题），可使用 `node scripts/fetch-toolchain.mjs electron` 下载到 `.toolchain`。脚本优先使用 `.toolchain` 和本地 npm 缓存，两个路径都有回退到 `node_modules` 的逻辑。

### 只想看界面，不想接 NAS？

`npm start` 后，侧栏点「添加本地音乐」，选择任意含音频的文件夹即可。或者运行 `npm run fixtures` 生成一套**原创合成测试曲库**，然后用「添加本地音乐」选 `tests/fixtures/library`。

---

## 测试

```powershell
npm install
npm test               # 单元 / 集成 / 元数据 / 更新 / 窗口形状
npm run fixtures       # 先准备合成测试曲库（需要 Python 3、numpy、Pillow）
npm run test:ui        # 窗口控制 + UI 稳定性 E2E（Windows，Electron）
```

- 测试位于 `tests/unit`、`tests/e2e`、`tests/helpers`。测试主要使用 Node 内置 `node:test` 和 Playwright Electron。
- `tests/fixtures/` **不会提交**（约 120 MB，都是 `scripts/generate-fixtures.py` 合成的原创音频 / 封面）。
- 部分 E2E 测试默认在隔离的临时 profile 中运行，并依赖 Windows 窗口环境 / 固定窗口尺寸；运行前可先看 `tests/README.md`。
- 维护者的验证方式：单元测试；WebDAV / fnOS mock 集成；在 Electron 下用隔离 profile 做首页 / 海报墙 / 来源管理 / 扫描封面歌词 / 全屏歌词 / 窗口尺寸 / 更新等端到端回归。

---

## 构建 Windows 安装包

```powershell
npm install
node scripts/fetch-toolchain.mjs nsis   # 仅当 .toolchain/nsis 不存在时
npm run desktop:build
```

- `scripts/build-desktop.mjs` 生成：
  - `build/desktop/win-unpacked/`（可运行的便携目录）
  - `release/Tingyu-Music-Setup-<version>.exe`（NSIS 安装包）
- FFmpeg 二进制不提交：`npm install` 会提供 `@ffmpeg-installer/win32-x64/ffmpeg.exe`；脚本优先 `resources/bin/ffmpeg.exe`，否则自动回退到依赖中。
- 安装器需要 NSIS（`.toolchain/nsis`，可由 `scripts/fetch-toolchain.mjs` 获取）以及 Windows 自带的 .NET Framework `csc.exe`。
- 公开仓库的构建脚本已对个人维护环境做了回退；如果你在 Windows 上遇到构建环境差异，欢迎提 Issue。
- **自建分发注意**：更新签名、更新地址、品牌名、图标都由你自行替换；不要使用维护者线上的更新源。请阅读 `src/main/update-config.js` 与 `scripts/update-keygen.mjs`。

官网源文件在 `website/landing/`：

```powershell
python website/github_site_build.py   # 生成 website/github_site/index.html（图片/字体/脚本全部内嵌）
```

---

## 项目目录

```text
.
├─ src/
│  ├─ main/                         Electron 主进程
│  │  ├─ main.js                   窗口、IPC、生命周期
│  │  ├─ config-store.js           本机曲库/设置/缓存/加密凭据
│  │  ├─ library.js                扫描、同步、来源测试
│  │  ├─ media-server.js           本地 HTTP Range / 转码缓存
│  │  ├─ metadata-fill.js          封面歌词匹配
│  │  ├─ updater.js / update-manifest.js / update-config.js
│  │  ├─ discovery.js / formats.js / metadata.js / window-shape.js / errors.js
│  │  ├─ adapters/                 fnos · smb · webdav · cloud115 · local
│  │  └─ vendor/115pan/            115pan-node 社区客户端（MIT）
│  └─ renderer/                    原生 HTML/CSS/JS 渲染层
│     ├─ index.html
│     ├─ js/app.js                 首页、海报墙、搜索、弹窗、全屏歌词
│     ├─ js/covers.js              封面水合/预载/缓存
│     ├─ js/player.js              音频播放、队列、进度、歌词同步
│     ├─ js/bridge.js / icons.js / utils.js
│     ├─ css/app.css / responsive.css
│     └─ assets/                   图标、字体（Inter OFL）、壁纸
├─ scripts/                        构建、更新清单/签名、工具链下载、合成夹具
├─ packaging/                      NSIS 模板、安装启动器 C# 源
├─ tests/                          单元、集成、E2E、mock、README
├─ website/                        官网源（landing/）+ 单文件构建器
├─ docs/screenshots/               真实界面截图（WebP，用于本 README / 官网）
├─ brand/                          品牌视觉源文件与导出
├─ assets/                         图标 master
├─ resources/bin/README.md         说明 FFmpeg 二进制从依赖获取，不提交
├─ package.json / package-lock.json
├─ LICENSE (MIT) / THIRD_PARTY_NOTICES.md
├─ CHANGELOG.md
└─ README.md
```

### 从哪里开始读源码？

- 想了解**窗口与入口**：`src/main/main.js` → `src/main/preload.js` → `src/renderer/js/bridge.js` → `src/renderer/js/app.js` 的 `init()`。
- 想了解**海报墙**：`app.js` 搜 `WALL_COLUMN_COUNT`、`wallColumnQueues`、`advanceWallPage`、`applyWallView`、`bindWallNavigation`；封面加载在 `src/renderer/js/covers.js`。
- 想了解**来源适配器**：`src/main/adapters/index.js`，以及每个 adapter 的 `list` / `read` / `test` 等方法；扫描与同步在 `library.js`。
- 想了解**播放**：`src/main/media-server.js` 与 `src/renderer/js/player.js`。
- 想了解**封面歌词补全**：`src/main/metadata-fill.js`、`metadata.js`；前端弹窗在 `app.js` 的 `metadataModalHtml`。
- 想了解**更新签名**：`src/main/update-manifest.js`、`updater.js`、`scripts/make-update-manifest.mjs`。
- 想改**官网**：`website/landing/`（HTML/CSS/JS/config/素材）和 `website/github_site_build.py`。

---

## 常见问题（FAQ）

**Q：需要注册听屿账号吗？**  
不需要。没有听屿账号，也没有云端会员。

**Q：歌从哪里来？**  
来自你自己添加的来源：飞牛音乐、SMB、WebDAV、115 网盘或本机文件夹。听屿不提供在线歌曲下载。

**Q：收费吗？**  
听屿源码以 MIT 开源，官方 Windows 安装包免费下载。第三方服务（如 115 网盘）可能有自己的账号 / 会员规则，与听屿无关。

**Q：会把我的歌上传到听屿的服务器吗？**  
不会。封面歌词匹配只发送查询信息；NAS / 网盘音频的传输只发生在你的电脑与来源之间。检查更新只请求更新清单。

**Q：删除来源会删 NAS / 网盘上的音乐吗？**  
不会。只删除听屿自己的来源记录、曲目索引与封面缓存；原始文件留在原处。

**Q：为什么最小缩放是 0.30×？还能更小吗？**  
0.30× 时 22 列刚好都在画面里、约 330 张封面可见并铺满窗口；再小就只剩很小的封面了。最大放大到 1.65×。

**Q：为什么只支持 Windows？**  
这是当前项目范围：Electron 桌面版、Windows 10 / 11 x64。没有 Android / iOS / macOS 版本。项目早期曾探索过 Android，现已移除。

**Q：为什么界面只有深色？**  
1.1.11 起只保留深色外观并移除了切换按钮；这是当前设计决定。1.1.14 清理了浅色主题的旧 CSS 和遗留资源，只保留深色变量，运行时固定 `data-theme="dark"`。

**Q：为什么 115 网盘有时登录失败 / 失效？**  
115 接入是社区 `115pan-node` 的非官方网页接口实现，不是官方开放平台；115 的接口、风控和登录状态变化可能导致失效。请更新到最新源码或等待适配。

**Q：扫描封面歌词找不到某首歌的封面 / 歌词？**  
公开目录可能没有匹配，也可能匹配不准被跳过；网络或服务暂时不可用也会失败。可以稍后再扫描。听屿不会伪造一个错误结果或修改原文件。

**Q：如何自己构建 / 修改并分发？**  
见上方「从源码运行」「构建 Windows 安装包」。分发修改版前请替换更新源和签名密钥，遵守 MIT 与第三方许可证。

**Q：遇到 Bug / 想聊聊听屿？**  
在 GitHub 提 Issue，或加 QQ 群 **777682935**。

---

## 当前状态与已知限制

- **版本**：1.1.15（2026-12-18），Windows 10 / 11 x64。
- **开发阶段**：个人项目持续迭代中；功能以 `CHANGELOG.md` 为准。
- 没有移动端 / macOS 版。
- 没有内置在线曲库；需要自备音乐来源。
- 115 网盘：社区非官方接口，稳定性取决于第三方；请自行评估。
- 封面 / 歌词：依赖公开目录与第三方服务，不能保证每首歌都有。
- SMB 真实共享的兼容性取决于 NAS / 路由器的 SMB 版本与权限配置；默认使用标准 SMB2/3 客户端。
- 测试与构建主要面向 Windows；其他操作系统不是当前支持目标。
- 默认更新地址与公钥是项目维护者的；**自建版本务必替换**（`src/main/update-config.js`）。
- 仓库公开的是源码；安装包由官网提供，或按上面的构建步骤自行生成。

---

## 参与贡献

- **Bug / 功能建议**：GitHub Issues（附 Windows 版本、听屿版本、操作步骤、报错文本或截图）。
- **代码**：Fork → 修改 → 尽量补充测试 → Pull Request。涉及 UI 的改动请说明 Windows 上的实际表现（屏幕尺寸 / 缩放比例 / 窗口大小）。
- **文档 / 官网截图**：可以补充不同 DPI、不同曲库规模下的体验记录。
- **不要提交**：`secrets/`、真实账号密码、个人 NAS IP / 端口、测试 profile、`node_modules`、`build/`、`release/`、`tests/fixtures/` 生成物、`resources/bin/ffmpeg.exe`。`.gitignore` 已排除常见项，提交前仍请 `git status` 自查。
- 你提交的贡献默认以 MIT License 授权；提交第三方代码请注明来源与许可证。

### 安全问题

如果发现可能导致凭据泄露、任意文件读取/写入、签名绕过、远程代码执行等安全问题，请**不要先发公开 Issue**；可在 QQ 群联系维护者或通过 GitHub 私信。一般 Bug 请直接开 Issue。仓库不包含任何更新私钥或用户数据；**切勿在 Issue / 截图 / 日志里粘贴密码、私钥或完整 NAS 地址**。

---

## 许可证与致谢

- 项目源码：[MIT License](LICENSE)。
- 第三方组件与资源、字体的许可证、115 社区客户端说明：[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
- 特别感谢这些开源项目与服务：**Electron / Chromium、FFmpeg、music-metadata、@marsaud/smb2、lz4js、qrcode、115pan-node、Playwright、NSIS、Inter、LRCLIB**，以及所有公开封面 / 歌词数据服务与测试、使用听屿的人。
- 本项目和 115、飞牛 / fnOS、Electron、FFmpeg、网易云音乐、QQ 音乐、Apple / iTunes 等公司或产品均无从属或背书关系；相关商标归其各自所有者。

> 听屿音乐 · 你的音乐，你的岛。  
> **官网与下载：** <https://liam2037.github.io/tingyu-music/> · <https://liam2037.github.io/tingyu-downloads/>  
> **QQ 群：** 777682935
