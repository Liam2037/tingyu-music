import { completeUrl } from "../util.ts";
import type { ClientBase } from "../client-base.ts";
import { SSOENT_TO_APP } from "../const.ts";

type P115ClientBase = ClientBase;

export const loginMultimediaNotesMethods = {

  // ========== Login API ==========

  /**
   * 获取当前的登录设备名，如果为 None，说明未能获得
   */
  async loginApp(this: P115ClientBase): Promise<string | null> {
    const ssoent = this.loginSsoent;
    if (!ssoent) return null;
    if (ssoent in SSOENT_TO_APP) return SSOENT_TO_APP[ssoent] ?? null;
    const device = await (this as any).loginDevice();
    if (!device) return null;
    return device["icon"] ?? null;
  },
  /**
   * 获取某个开放应用的授权信息
   * GET https://qrcodeapi.115.com/app/1.0/web/1.0/user/getAppAuthDetail
   * :payload:
   * - auth_id: int | str 💡 授权 id
   */
  async loginOpenAuthDetail(this: P115ClientBase, payload: number | string | Record<string, any>, app = "web", baseUrl = "https://qrcodeapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/app/1.0/${app}/1.0/user/getAppAuthDetail`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { auth_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { auth_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取所有授权的开放应用的列表
   * GET https://qrcodeapi.115.com/app/1.0/web/1.0/user/getAppAuthList
   */
  async loginOpenAuthList(this: P115ClientBase, app = "web", baseUrl = "https://qrcodeapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/app/1.0/${app}/1.0/user/getAppAuthList`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 取消某个开放应用的授权
   * GET https://qrcodeapi.115.com/app/1.0/web/1.0/user/deauthApp
   * :payload:
   * - auth_id: int | str 💡 授权 id
   */
  async loginOpenDeauth(this: P115ClientBase, payload: number | string | Record<string, any>, app = "web", baseUrl = "https://qrcodeapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/app/1.0/${app}/1.0/user/deauthApp`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { auth_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { auth_id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 检查当前 cookies 的登录状态信息，并且自最近一次登录的 60 秒后，使当前设备下除最近一次登录外的所有 cookies 失效
   * GET https://qrcodeapi.115.com/app/1.0/web/1.0/check/sso
   */
  async loginCheckSso(this: P115ClientBase, app = "web", baseUrl = "https://qrcodeapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/app/1.0/${app}/1.0/check/sso`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 获取当前的登录设备的信息，如果为 None，也不代表当前的 cookies 被下线，只能说明有更晚的登录到同一设备
   */
  async loginDevice(this: P115ClientBase): Promise<any> {
    const ssoent = this.loginSsoent;
    if (!ssoent) return null;
    const resp = await (this as any).loginDevices();
    const devices: any[] = resp?.["data"]?.["list"] ?? [];
    for (let i = devices.length - 1; i >= 0; i--) {
      if (devices[i]?.["ssoent"] === ssoent) return devices[i];
    }
    return null;
  },
  /**
   * 获取所有的已登录设备的信息，不过当前的 cookies 必须是登录状态（未退出或未失效）
   * GET https://qrcodeapi.115.com/app/1.0/web/1.0/login_log/login_devices
   */
  async loginDevices(this: P115ClientBase, app = "web", baseUrl = "https://qrcodeapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/app/1.0/${app}/1.0/login_log/login_devices`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 获取登录信息
   * GET https://proapi.115.com/android/2.0/login_info
   */
  async loginInfo(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/login_info`, base_url: baseUrl, app: app });
    return this.request(api);
  },
  /**
   * 获取登录信息日志列表
   * GET https://qrcodeapi.115.com/app/1.0/web/1.0/login_log/log
   * :payload:
   * - start: int = 0
   * - limit: int = 100
   */
  async loginLog(this: P115ClientBase, payload: Record<string, any> = {}, app = "web", baseUrl = "https://qrcodeapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/app/1.0/${app}/1.0/login_log/log`, base_url: baseUrl });
    return this.request(api, { params: payload });
  },
  /**
   * 当前登录的设备总数和最近登录的设备
   * GET https://qrcodeapi.115.com/app/1.0/web/1.0/login_log/login_online
   */
  async loginOnline(this: P115ClientBase, app = "web", baseUrl = "https://qrcodeapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/app/1.0/${app}/1.0/login_log/login_online`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 检查是否已登录
   * GET https://my.115.com/?ct=guide&ac=status
   */
  async loginStatus(this: P115ClientBase, baseUrl = "https://my.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "guide", ac: "status" } });
    return this.request(api);
  },

  // ========== Logout API ==========

  /**
   * 退出登录状态（可以把某个客户端下线，所有已登录设备可从 `login_devices` 获取）
   * GET https://qrcodeapi.115.com/app/1.0/{app}/1.0/logout/logout
   * :param app: 退出登录的 app
   * -----
   * :设备列表如下:
   * +-------+----------+------------+----------------------+
   * | No.   | ssoent   | app        | description          |
   * +=======+==========+============+======================+
   * | 01    | A1       | web        | 115生活_网页端       |
   * +-------+----------+------------+----------------------+
   * | --    | A1       | desktop    | 115浏览器            |
   * +-------+----------+------------+----------------------+
   * | --    | A2       | ?          | 未知: android        |
   * +-------+----------+------------+----------------------+
   * | --    | A3       | ?          | 未知: ios            |
   * +-------+----------+------------+----------------------+
   * | --    | A4       | ?          | 未知: ipad           |
   * +-------+----------+------------+----------------------+
   * | --    | B1       | ?          | 未知: android        |
   * +-------+----------+------------+----------------------+
   * | 02    | D1       | ios        | 115生活_苹果端       |
   * +-------+----------+------------+----------------------+
   * | 03    | D2       | bios       | 未知: ios            |
   * +-------+----------+------------+----------------------+
   * | 04    | D3       | 115ios     | 115_苹果端           |
   * +-------+----------+------------+----------------------+
   * | 05    | F1       | android    | 115生活_安卓端       |
   * +-------+----------+------------+----------------------+
   * | 06    | F2       | bandroid   | 未知: android        |
   * +-------+----------+------------+----------------------+
   * | 07    | F3       | 115android | 115_安卓端           |
   * +-------+----------+------------+----------------------+
   * | 08    | H1       | ipad       | 115生活_苹果平板端   |
   * +-------+----------+------------+----------------------+
   * | 09    | H2       | bipad      | 未知: ipad           |
   * +-------+----------+------------+----------------------+
   * | 10    | H3       | 115ipad    | 115_苹果平板端       |
   * +-------+----------+------------+----------------------+
   * | 11    | I1       | tv         | 115生活_安卓电视端   |
   * +-------+----------+------------+----------------------+
   * | 12    | I2       | apple_tv   | 115生活_苹果电视端   |
   * +-------+----------+------------+----------------------+
   * | 13    | M1       | qandriod   | 115管理_安卓端       |
   * +-------+----------+------------+----------------------+
   * | 14    | N1       | qios       | 115管理_苹果端       |
   * +-------+----------+------------+----------------------+
   * | 15    | O1       | qipad      | 115管理_苹果平板端   |
   * +-------+----------+------------+----------------------+
   * | 16    | P1       | os_windows | 115生活_Windows端    |
   * +-------+----------+------------+----------------------+
   * | 17    | P2       | os_mac     | 115生活_macOS端      |
   * +-------+----------+------------+----------------------+
   * | 18    | P3       | os_linux   | 115生活_Linux端      |
   * +-------+----------+------------+----------------------+
   * | 19    | R1       | wechatmini | 115生活_微信小程序端 |
   * +-------+----------+------------+----------------------+
   * | 20    | R2       | alipaymini | 115生活_支付宝小程序 |
   * +-------+----------+------------+----------------------+
   * | 21    | S1       | harmony    | 115_鸿蒙端           |
   * +-------+----------+------------+----------------------+
   */
  async logoutByApp(this: P115ClientBase, app?: string, baseUrl = "https://qrcodeapi.115.com"): Promise<void> {
    if (!app) {
      app = await (this as any).loginApp() ?? "web";
    }
    if (app === "desktop") app = "web";
    const api = completeUrl({ path: `/app/1.0/${app}/1.0/logout/logout`, base_url: baseUrl });
    await this.request(api, { parse: null });
  },
  /**
   * 退出登录状态（可以把某个客户端下线，所有已登录设备可从 `login_devices` 获取）
   * POST https://qrcodeapi.115.com/app/1.0/web/1.0/logout/mange
   * :payload:
   * - ssoent: str
   * -----
   * :设备列表如下:
   * +-------+----------+------------+----------------------+
   * | No.   | ssoent   | app        | description          |
   * +=======+==========+============+======================+
   * | 01    | A1       | web        | 115生活_网页端       |
   * +-------+----------+------------+----------------------+
   * | --    | A1       | desktop    | 115浏览器            |
   * +-------+----------+------------+----------------------+
   * | --    | A2       | ?          | 未知: android        |
   * +-------+----------+------------+----------------------+
   * | --    | A3       | ?          | 未知: ios            |
   * +-------+----------+------------+----------------------+
   * | --    | A4       | ?          | 未知: ipad           |
   * +-------+----------+------------+----------------------+
   * | --    | B1       | ?          | 未知: android        |
   * +-------+----------+------------+----------------------+
   * | 02    | D1       | ios        | 115生活_苹果端       |
   * +-------+----------+------------+----------------------+
   * | 03    | D2       | bios       | 未知: ios            |
   * +-------+----------+------------+----------------------+
   * | 04    | D3       | 115ios     | 115_苹果端           |
   * +-------+----------+------------+----------------------+
   * | 05    | F1       | android    | 115生活_安卓端       |
   * +-------+----------+------------+----------------------+
   * | 06    | F2       | bandroid   | 未知: android        |
   * +-------+----------+------------+----------------------+
   * | 07    | F3       | 115android | 115_安卓端           |
   * +-------+----------+------------+----------------------+
   * | 08    | H1       | ipad       | 115生活_苹果平板端   |
   * +-------+----------+------------+----------------------+
   * | 09    | H2       | bipad      | 未知: ipad           |
   * +-------+----------+------------+----------------------+
   * | 10    | H3       | 115ipad    | 115_苹果平板端       |
   * +-------+----------+------------+----------------------+
   * | 11    | I1       | tv         | 115生活_安卓电视端   |
   * +-------+----------+------------+----------------------+
   * | 12    | I2       | apple_tv   | 115生活_苹果电视端   |
   * +-------+----------+------------+----------------------+
   * | 13    | M1       | qandriod   | 115管理_安卓端       |
   * +-------+----------+------------+----------------------+
   * | 14    | N1       | qios       | 115管理_苹果端       |
   * +-------+----------+------------+----------------------+
   * | 15    | O1       | qipad      | 115管理_苹果平板端   |
   * +-------+----------+------------+----------------------+
   * | 16    | P1       | os_windows | 115生活_Windows端    |
   * +-------+----------+------------+----------------------+
   * | 17    | P2       | os_mac     | 115生活_macOS端      |
   * +-------+----------+------------+----------------------+
   * | 18    | P3       | os_linux   | 115生活_Linux端      |
   * +-------+----------+------------+----------------------+
   * | 19    | R1       | wechatmini | 115生活_微信小程序端 |
   * +-------+----------+------------+----------------------+
   * | 20    | R2       | alipaymini | 115生活_支付宝小程序 |
   * +-------+----------+------------+----------------------+
   * | 21    | S1       | harmony    | 115_鸿蒙端           |
   * +-------+----------+------------+----------------------+
   */
  async logoutBySsoent(this: P115ClientBase, app = "web", baseUrl = "https://qrcodeapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/app/1.0/${app}/1.0/logout/mange`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { ssoent: payload };
    return this.request(api, { method: "POST", data: payload });
  },

  // ========== Message API ==========

  /**
   * 获取提示消息
   * GET https://pmsg.115.com/api/1.0/app/1.0/contact/ls
   * :payload:
   * - limit: int = 115
   * - skip: int = 0
   * - t: 0 | 1 = 1
   */
  async msgContactsLs(this: P115ClientBase, payload: number | string | Record<string, any> = 0, baseUrl = "https://pmsg.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/app/1.0/contact/ls`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { skip: payload };
    if (typeof payload !== "object" || payload === null) payload = { skip: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取提示消息
   * GET https://msg.115.com/?ct=contacts&ac=notice&client=web
   */
  async msgContactsNotice(this: P115ClientBase, baseUrl = "https://msg.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "contacts", ac: "notice", client: "web" } });
    return this.request(api);
  },
  /**
   * 获取 websocket 链接
   * GET https://msg.115.com/?ct=im&ac=get_websocket_host
   * .. note::
   * 用返回数据构造链接，可由此监听 websocket 消息
   * `wss://{server}/?uid={user_id}&session={session_id}&client_version=100&client_type=5&sequence_id=0&source=web&device_id=0000000000000000000000000000000000000000`
   */
  async msgGetWebsocketHost(this: P115ClientBase, baseUrl = "https://msg.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "im", ac: "get_websocket_host" } });
    return this.request(api);
  },

  // ========== Multimedia API ==========

  /**
   * 我听：自建听单（合集）列表
   * GET https://webapi.115.com/multimedia/collection_listen
   * .. todo::
   * 暂不清楚 `sort` 字段各个取值的含义
   * :payload:
   * - channel_id: int = 1
   * - limit: int = 32
   * - offset: int = 0
   * - sort: int = <default> 💡 排序依据
   * - asc: 0 | 1 = <default> 💡 是否升序排列
   */
  async multimediaCollectionListen(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/collection_listen`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 我听：设置听单（合集）
   * POST https://webapi.115.com/multimedia/collection_listen
   * :payload:
   * - multimedia_id: int 💡 专辑（详情） id
   * - channel_id: int = 1
   * - collection: 0 | 1 = 1 💡 是否设为合集：0:取消 1:设置（设为合集后，该内容将出现在【自建听单】列表中）
   */
  async multimediaCollectionListenSet(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/collection_listen`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { multimedia_id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 我看：自建合集列表
   * GET https://webapi.115.com/multimedia/collection_watch
   * .. todo::
   * 暂不清楚 `sort` 字段各个取值的含义
   * :payload:
   * - channel_id: int = 5
   * - limit: int = 32
   * - offset: int = 0
   * - sort: int = <default> 💡 排序依据
   * - asc: 0 | 1 = <default> 💡 是否升序排列
   */
  async multimediaCollectionWatch(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/collection_watch`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 我看：设置合集
   * POST https://webapi.115.com/multimedia/collection_watch
   * :payload:
   * - multimedia_id: int 💡 专辑（详情） id
   * - channel_id: int = 5
   * - collection: 0 | 1 = 1 💡 是否设为合集：0:取消 1:设置（设为合集后，该内容将出现在自建合集列表中）
   */
  async multimediaCollectionWatchSet(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/collection_watch`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { multimedia_id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 我听：专辑（详情）列表 或 专辑（详情）的基本信息和文件列表
   * GET https://webapi.115.com/multimedia/listen
   * .. note::
   * - 指定 `multimedia_id`，则罗列此专辑（详情）的基本信息和文件列表
   * - 指定 `parent_id`，则罗列关联此 id 的专辑（详情）列表
   * - 都不指定，则罗列所有专辑（详情）列表
   * .. todo::
   * 暂不清楚 `sort` 字段各个取值的含义
   * .. todo::
   * 暂不清楚 `date` 字段的格式要求
   * .. todo::
   * 应该还可以选择【维度】和【时间区间】，但是目前 115 的网页版还未完成此功能
   * .. note::
   * 一个 multimedia_id 对应的专辑被称为详情，如果它还关联到其它 multimedia_id，也就是它们的 parent_id，或者被主动【设为合集】，称为合集
   * :payload:
   * - channel_id: int = 1
   * - parent_id: int = <default> 💡 关联的专辑（详情） id
   * - multimedia_id: int = <default> 💡 专辑（详情） id
   * - limit: int = <default> 💡 最多返回数量
   * - offset: int = <default> 💡 索引偏移，索引从 0 开始计算
   * - sort: int = <default> 💡 排序依据
   * - asc: 0 | 1 = <default> 💡 是否升序排列
   * - visit_type: int = <default> 💡 已知：0:全部 1:已听 2:未听
   * - type_id: int = <default> 💡 分类 id
   * - related_name: str = <default> 💡 相关人员名称
   * - collection: 0 | 1 = <default> 💡 内容类型：<default>:全部 0:属性 1:合集
   * - date: str = <default> 💡 日期、月份或者年份
   */
  async multimediaListen(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/listen`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { multimedia_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 我听：更新专辑（详情）
   * POST https://webapi.115.com/multimedia/listen
   * :payload:
   * - multimedia_id: int 💡 专辑（详情） id
   * - channel_id: int = 1
   * - parent_id: int = <default> 💡 关联的专辑（详情） id（作为当前专辑（详情）的上级）
   * - custom_sort: int = <default> 💡 自定义排序
   * - title: str = <default> 💡 标题
   * - description: str = <default> 💡 简介
   * - cover: str = <default> 💡 封面图片的提取码
   * - country: str = <default> 💡 国家/地区
   * - language: str = <default> 💡 语言，多个用逗号 "," 隔开
   * - release_date: str = <default> 💡 发行日期，格式为 YYYY-MM-DD
   * - type_id: int | str = <default> 💡 类型 id
   * - type_id[]: int | str
   * - ...
   * - type_id[0]: int | str
   * - type_id[1]: int | str
   * - ...
   * - related_id[][{related_id}]: str 💡 相关人员，是 id 到 名字 的映射关系
   * - ...
   * - rating[1]: int | float | str = <default> 💡 评分：豆瓣
   * - rating[2]: int | float | str = <default> 💡 评分：猫眼
   * - rating[3]: int | float | str = <default> 💡 评分：烂番茄
   * - rating[4]: int | float | str = <default> 💡 评分：优酷
   * - rating[5]: int | float | str = <default> 💡 评分：115
   * - rating[6]: int | float | str = <default> 💡 评分：IMDB
   * - extra_info: str = <default> 💡 附加信息，是一个 JSON object 序列化为字符串，初始值为 '{"version":"","timbre":"","track":"","scene":""}'
   * - is_delete: 0 | 1 = <default> 💡 是否删除
   */
  async multimediaListenUpdate(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/listen`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 我看：专辑（详情）列表 或 专辑（详情）的基本信息和文件列表
   * GET https://webapi.115.com/multimedia/watch
   * .. note::
   * - 指定 `multimedia_id`，则罗列此专辑（详情）的基本信息和文件列表
   * - 指定 `parent_id`，则罗列关联此 id 的专辑（详情）列表
   * - 都不指定，则罗列所有专辑（详情）列表
   * .. todo::
   * 暂不清楚 `sort` 字段各个取值的含义
   * .. todo::
   * 暂不清楚 `date` 字段的格式要求
   * .. todo::
   * 应该还可以选择【维度】和【时间区间】，但是目前 115 的网页版还未完成此功能
   * .. note::
   * 一个 multimedia_id 对应的专辑被称为详情，如果它还关联到其它 multimedia_id，也就是它们的 parent_id，或者被主动【设为合集】，称为合集
   * :payload:
   * - channel_id: int = 5
   * - parent_id: int = <default> 💡 关联的专辑（详情） id
   * - multimedia_id: int = <default> 💡 专辑（详情） id
   * - limit: int = <default> 💡 最多返回数量
   * - offset: int = <default> 💡 索引偏移，索引从 0 开始计算
   * - sort: int = <default> 💡 排序依据
   * - asc: 0 | 1 = <default> 💡 是否升序排列
   * - visit_type: int = <default> 💡 已知：0:全部 1:已看 2:未看
   * - type_id: int = <default> 💡 分类 id
   * - related_name: str = <default> 💡 相关人员名称
   * - collection: 0 | 1 = <default> 💡 内容类型：<default>:全部 0:详情 1:合集
   * - date: str = <default> 💡 日期、月份或者年份
   * - keyword: str = <default> 💡 搜索关键词
   */
  async multimediaWatch(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/watch`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { multimedia_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 我看：更新专辑（详情）
   * POST https://webapi.115.com/multimedia/watch
   * :payload:
   * - multimedia_id: int 💡 专辑（详情） id
   * - channel_id: int = 5
   * - parent_id: int = <default> 💡 关联的专辑（详情） id（作为当前专辑（详情）的上级）
   * - custom_sort: int = <default> 💡 自定义排序
   * - title: str = <default> 💡 标题
   * - description: str = <default> 💡 简介
   * - cover: str = <default> 💡 封面图片的提取码
   * - country: str = <default> 💡 国家/地区
   * - language: str = <default> 💡 语言，多个用逗号 "," 隔开
   * - release_date: str = <default> 💡 发行日期，格式为 YYYY-MM-DD
   * - type_id: int | str = <default> 💡 类型 id
   * - type_id[]: int | str
   * - ...
   * - type_id[0]: int | str
   * - type_id[1]: int | str
   * - ...
   * - related_id[][{related_id}]: str 💡 相关人员，是 id 到 名字 的映射关系
   * - ...
   * - rating[1]: int | float | str = <default> 💡 评分：豆瓣
   * - rating[2]: int | float | str = <default> 💡 评分：猫眼
   * - rating[3]: int | float | str = <default> 💡 评分：烂番茄
   * - rating[4]: int | float | str = <default> 💡 评分：优酷
   * - rating[5]: int | float | str = <default> 💡 评分：115
   * - rating[6]: int | float | str = <default> 💡 评分：IMDB
   * - extra_info: str = <default> 💡 附加信息，是一个 JSON object 序列化为字符串，初始值为 '{"version":"","timbre":"","track":"","scene":""}'
   * - is_delete: 0 | 1 = <default> 💡 是否删除
   */
  async multimediaWatchUpdate(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/watch`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 我听：【最近在听】列表
   * GET https://webapi.115.com/multimedia/recent_listen
   * :payload:
   * - channel_id: int = 1
   * - limit: int = 32
   * - offset: int = 0
   */
  async multimediaRecentListen(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/recent_listen`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 我听：更新【最近在听】
   * POST https://webapi.115.com/multimedia/recent_listen
   * .. note::
   * 目前仅支持 clear 操作，即 清空所有记录
   * :payload:
   * - channel_id: int = 1
   * - action: str = "clear"
   */
  async multimediaRecentListenUpdate(this: P115ClientBase, payload: Record<string, any> = {}, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/recent_listen`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 我看：【最近观看】列表
   * GET https://webapi.115.com/multimedia/recent_watch
   * :payload:
   * - channel_id: int = 5
   * - limit: int = 32
   * - offset: int = 0
   */
  async multimediaRecentWatch(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/recent_watch`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 我听：更新【最近观看】
   * POST https://webapi.115.com/multimedia/recent_watch
   * .. note::
   * 目前仅支持 clear 操作，即 清空所有记录
   * :payload:
   * - channel_id: int = 5
   * - action: str = "clear"
   */
  async multimediaRecentWatchUpdate(this: P115ClientBase, payload: Record<string, any> = {}, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/recent_watch`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 我听&我看：罗列专辑（详情）的关联文件
   * GET https://webapi.115.com/multimedia/relate_file
   * :payload:
   * - multimedia_id: int 💡 专辑（详情） id
   * - channel_id: int = 1 💡 频道 id，已知：1:音乐 5:视频
   * - limit: int = 32
   * - offset: int = 0
   * - o: "custom_sort" | "file_name" | "file_size" | "created_time" = <default> 💡 排序依据
   * - asc: 0 | 1 = <default> 💡 是否升序排列
   */
  async multimediaRelateFile(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/relate_file`, base_url: baseUrl });
    return this.request(api, { params: payload });
  },
  /**
   * 我听&我看：更新专辑（详情）的关联文件
   * POST https://webapi.115.com/multimedia/relate_file
   * .. note::
   * 指定 `multimedia_id` 时，则针对相应的专辑（详情）进行文件增删；未指定时，则自动创建新的专辑（详情）
   * :payload:
   * - file_ids: int | str 💡 文件 id，多个用逗号 "," 隔开
   * - op: str = "relate" 💡 已知："relate":添加 "delete":删除 "update":更新
   * - channel_id: int = 1 💡 频道 id，已知：1:音乐 5:视频
   * - multimedia_id: int = <default> 💡 专辑（详情） id
   * - one_by_one: 0 | 1 = <default> 💡 （未指定 `multimedia_id` 时生效）是否分别创建专辑（详情）：0:为所选文件创建为一个详情页 1:为每个文件创建单独的详情页
   * - visited: 0 | 1 = <default> 💡 是否标记为访问过
   */
  async multimediaRelateFileUpdate(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/relate_file`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 我听&我看：人员列表
   * GET https://webapi.115.com/multimedia/related
   * :payload:
   * - channel_id: int = 1 💡 频道 id，已知：1:音乐 5:视频
   */
  async multimediaRelated(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/related`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { channel_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 我听&我看：更新人员
   * GET https://webapi.115.com/multimedia/related
   * .. note::
   * 未指定 `related_id` 时，则是添加（此时需要指定 `related_name`）；指定时，则是修改
   * .. todo::
   * 暂不支持删除人员
   * :payload:
   * - related_name: str 💡 相关人员名字
   * - channel_id: int = 1 💡 频道 id，已知：1:音乐 5:视频
   * - related_id: int = <default> 💡 相关人员 id
   */
  async multimediaRelatedUpdate(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/related`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 我听&我看：分类列表
   * GET https://webapi.115.com/multimedia/type
   * :payload:
   * - channel_id: int = 1 💡 频道 id，已知：1:音乐 5:视频
   * - parent_id: int = <default>
   */
  async multimediaType(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/type`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { channel_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 我听&我看：更新分类
   * GET https://webapi.115.com/multimedia/type
   * .. note::
   * 目前支持创建最多 3 级分类，`parent_id=0` 时为 1 级分类
   * .. note::
   * 未指定 `type_id` 时，则是添加（此时需要指定 `type_name`）；指定时，则是修改
   * .. todo::
   * 暂不支持删除分类
   * :payload:
   * - channel_id: int = 1 💡 频道 id，已知：1:音乐 5:视频
   * - parent_id: int = <default> 💡 上级分类 id
   * - type_id: int = <default> 💡 分类 id
   * - type_name: str = <default> 💡 分类名称
   * - sort: int = <default> 💡 序号
   */
  async multimediaTypeUpdate(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/multimedia/type`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },

  // ========== Note API ==========

  /**
   * 罗列书签（网址收藏夹）
   * GET https://bookmark.115.com/api/bookmark_list.php
   * .. note::
   * 这个接口支持 GET 和 POST 请求方法
   * :payload:
   * - search_value: str = ""
   * - parent_id: int = 0
   * - limit: int = 1150
   * - offset: int = 0
   */
  async noteBookmarkList(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://bookmark.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/bookmark_list.php`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    if (typeof payload !== "object" || payload === null) payload = { search_value: payload };
    return this.request(api, { data: payload });
    return this.request(api, { params: payload });
  },
  /**
   * 添加记录分类
   * POST https://note.115.com/?ct=note&ac=addcate
   * :payload:
   * - cname: str 💡 最多允许 20 个字符
   */
  async noteCateAdd(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "note", ac: "addcate" } });
    if (typeof payload === "string") payload = { cname: payload };
    if (typeof payload !== "object" || payload === null) payload = { cname: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 删除记录分类
   * POST https://note.115.com/?ct=note&ac=delcate
   * :payload:
   * - cid: int 💡 分类 id
   * - action: str = <default>
   */
  async noteCateDel(this: P115ClientBase, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "note", ac: "delcate" } });
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 改名记录分类
   * POST https://note.115.com/?ct=note&ac=upcate
   * :payload:
   * - cid: int   💡 分类 id
   * - cname: str 💡 分类名，最多 20 个字符
   */
  async noteCateUpdate(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "node", ac: "upcate" } });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取记录分类列表
   * GET https://note.115.com/?ct=note&ac=cate
   * :payload:
   * - has_picknews: 0 | 1 = 1 💡 是否显示 id 为负数的分类
   */
  async noteCateList(this: P115ClientBase, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "note", ac: "cate" } });
    return this.request(api, { params: payload });
  },
  /**
   * 获取记录分类列表
   * GET https://note.115.com/api/2.0/api.php?ac=get_category
   * :payload:
   * - has_picknews: 0 | 1 = 1 💡 是否显示 id 为负数的分类
   * - is_all: 0 | 1 = <default> 💡 是否显示全部
   * - has_msg: 0 | 1 = <default>
   */
  async noteCateList2(this: P115ClientBase, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/2.0/api.php`, base_url: baseUrl });
    return this.request(api, { params: payload });
  },
  /**
   * 删除记录
   * POST https://note.115.com/?ct=note&ac=delete
   * :payload:
   * - nid: int | str 💡 记录 id，多个用逗号 "," 隔开
   */
  async noteDel(this: P115ClientBase, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "note", ac: "delete" } });
    if (typeof payload !== "object" || payload === null) payload = { nid: payload };
    if (typeof payload !== "object" || payload === null) payload = { nid: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 删除记录
   * POST https://note.115.com/api/2.0/api.php?ac=note_delete
   * :payload:
   * - nid: int | str 💡 记录 id，多个用逗号 "," 隔开
   */
  async noteDel2(this: P115ClientBase, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/2.0/api.php`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { nid: payload };
    if (typeof payload !== "object" || payload === null) payload = { nid: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取备忘（记录/笔记/记事）数据
   * GET https://note.115.com/?ct=note&ac=detail
   * :payload:
   * - nid: int 💡 记录 id
   */
  async noteDetail(this: P115ClientBase, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "note", ac: "detail" } });
    if (typeof payload !== "object" || payload === null) payload = { nid: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取备忘（记录/笔记/记事）数据
   * GET https://note.115.com/api/2.0/api.php?ac=note_detail
   * :payload:
   * - nid: int 💡 记录 id
   * - has_picknews: 0 | 1 = <default>
   * - is_html: 0 | 1 = <default>
   * - copy: 0 | 1 = <default>
   */
  async noteDetail2(this: P115ClientBase, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/2.0/api.php`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { nid: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 给记录修改附件
   * POST https://note.115.com/?ct=note&ac=edit_attaches
   * .. attention::
   * 每个附件的大小必须控制在 200 MB 以内，这也是网页版所允许的单次下载的最大文件
   * :payload:
   * - nid: int 💡 记录 id
   * - pickcodes: str 💡 附件的提取码，多个用逗号 "," 隔开
   * - op: "add" | "del" | "save" = "add" 💡 操作类型："add":添加 "del":去除 "save":置换
   */
  async noteEditAttaches(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "note", ac: "edit_attaches" } });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取星标备忘（记录/笔记/记事）列表
   * GET https://note.115.com/?ct=note&ac=get_fav_note_list
   * :payload:
   * - start: int = 0    💡 开始索引，从 0 开始
   * - limit: int = 1150 💡 最多返回数量
   */
  async noteFavList(this: P115ClientBase, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "note", ac: "get_fav_note_list" } });
    if (typeof payload !== "object" || payload === null) payload = { start: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 给记录添加或去除星标
   * POST https://note.115.com/?ct=note&ac=fav
   * :payload:
   * - note_id: int 💡 记录 id
   * - op: "add" | "del" = "add" 💡 操作类型："add":添加 "del":去除
   */
  async noteFavSet(this: P115ClientBase, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "note", ac: "fav" } });
    if (typeof payload !== "object" || payload === null) payload = { note_id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 批量获取图片的预览图链接
   * POST https://note.115.com?ct=note&ac=get_pic_url
   * .. hint::
   * 这个接口获取的链接似乎长久有效，而且支持任何文件（只要有人上传过），但限制文件大小在 50 MB 以内
   * :payload:
   * - rs: str 💡 图片的 sha1 （必须大写）或者 f"{oss_bucket}_{oss_object}"（由 `upload_file_image` 接口的响应获得），后者跳转次数更少、响应更快
   * - rs[]: str
   * - ...
   * - rs[0]: str
   * - rs[1]: str
   * - ...
   * - module: int = <default>
   * - file_names[]: str = <default>
   * - ...
   * - type[]: int = <default>
   * - ...
   */
  async noteGetPicUrl(this: P115ClientBase, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "note", ac: "get_pic_url" } });
    if (typeof payload === "string") payload = { rs: payload };
    if (typeof payload !== "object" || payload === null) payload = { rs: payload };
  },
  /**
   * 批量获取图片的预览图链接
   * POST https://note.115.com/api/2.0/api.php?ac=get_pic_url
   * .. hint::
   * 这个接口获取的链接似乎长久有效，而且支持任何文件（只要有人上传过），但限制文件大小在 50 MB 以内
   * :payload:
   * - rs: str 💡 图片的 sha1 （必须大写）或者 f"{oss_bucket}_{oss_object}"（由 `upload_file_image` 接口的响应获得），后者跳转次数更少、响应更快
   * - rs[]: str
   * - ...
   * - rs[0]: str
   * - rs[1]: str
   * - ...
   * - module: int = <default>
   * - file_names[]: str = <default>
   * - ...
   * - type[]: int = <default>
   * - ...
   */
  async noteGetPicUrl2(this: P115ClientBase, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/2.0/api.php`, base_url: baseUrl });
    if (typeof payload === "string") payload = { rs: payload };
    if (typeof payload !== "object" || payload === null) payload = { rs: payload };
  },
  /**
   * 检查记录是否被星标
   * .. note::
   * 这个接口支持 GET 和 POST 请求方法
   * GET https://note.115.com/api/2.0/api.php?ac=is_fav
   * :payload:
   * - note_id: int | str 💡 多个用逗号隔开
   */
  async noteIsFav(this: P115ClientBase, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/2.0/api.php`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { note_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { note_id: payload };
    return this.request(api, { data: payload });
    return this.request(api, { params: payload });
  },
  /**
   * 获取备忘（记录/笔记/记事）列表
   * GET https://note.115.com/?ct=note
   * :payload:
   * - ac: "" | "all" = "all"  💡 如果为 "all"，则显示完整信息，如果为 ""，则显示简要信息（只有标题，没有内容文本）
   * - start: int = 0          💡 开始索引，从 0 开始
   * - page_size: int = 1150   💡 分页大小，相当于 `limit`
   * - cid: int = 0            💡 分类 id：0:全部 -10:云收藏 -15:消息备忘
   * - has_picknews: 0 | 1 = 1 💡 是否显示 id 为负数的分类
   * - keyword: str = <default>
   * - recently: 0 | 1 = <default> 💡 是否为最近
   */
  async noteList(this: P115ClientBase, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "note" } });
    if (typeof payload !== "object" || payload === null) payload = { start: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取备忘（记录/笔记/记事）列表
   * GET https://note.115.com/api/2.0/api.php?ac=note_list
   * :payload:
   * - start: int = 0    💡 开始索引，从 0 开始
   * - limit: int = 1150 💡 分页大小
   * - cid: int = 0      💡 分类 id：0:全部 -10:云收藏 -15:消息备忘
   * - only_public: 0 | 1 = <default>
   * - msg_note: 0 | 1 = <default>
   */
  async noteList2(this: P115ClientBase, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/2.0/api.php`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { start: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 保存备忘（记录/笔记/记事）
   * POST https://note.115.com/?ct=note&ac=save
   * :payload:
   * - nid: int = <default>       💡 记录 id，如果提供就是更新，否则就是新建
   * - content: str = <default>   💡 记录的文本，最多 50000 个字符
   * - title: str = <default>     💡 标题，最多 927 个字节，可以为空
   * - cid: int = 0               💡 分类 id
   * - is_html: 0 | 1 = 0         💡 是否 HTML，如果为 1，则会自动加上标签（例如 <p>），以使内容成为合法的 HTML
   * - pickcodes: str = <default> 💡 附件的提取码，多个用逗号 "," 隔开
   * - tags: str = <default>      💡 标签文本
   * - tags[]: str = <default>    💡 标签文本（多个用 "[]" 后缀）
   * - ...
   * - tags[0]: str = <default>   💡 标签文本（多个用 "[0]","[1]",... 后缀）
   * - tags[1]: str = <default>   💡 标签文本
   * - ...
   * - toc_ids: int | str = <default>
   */
  async noteSave(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "note", ac: "save" } });
    if (typeof payload === "string") payload = { content: payload };
    if (typeof payload !== "object" || payload === null) payload = { content: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 编辑备忘（记录/笔记/记事）
   * POST https://note.115.com/api/2.0/api.php?ac=note_edit
   * :payload:
   * - nid: int = <default>       💡 记录 id，如果提供就是更新，否则就是新建
   * - content: str = <default>   💡 记录的文本，最多 50000 个字符
   * - title: str = <default>     💡 标题，最多 927 个字节，可以为空
   * - cid: int = <default>       💡 分类 id
   * - is_html: 0 | 1 = <default> 💡 是否 HTML，如果为 1，则会自动加上标签（例如 <p>），以使内容成为合法的 HTML
   * - pickcodes: str = <default> 💡 附件的提取码，多个用逗号 "," 隔开
   * - tags: str = <default>      💡 标签文本
   * - tags[]: str = <default>    💡 标签文本（多个用 "[]" 后缀）
   * - ...
   * - tags[0]: str = <default>   💡 标签文本（多个用 "[0]","[1]",... 后缀）
   * - tags[1]: str = <default>   💡 标签文本
   * - ...
   */
  async noteSave2(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/2.0/api.php`, base_url: baseUrl });
    if (typeof payload === "string") payload = { content: payload };
    if (typeof payload !== "object" || payload === null) payload = { content: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 搜索备忘（记录/笔记/记事）
   * .. note::
   * 这个接口支持 GET 和 POST 请求方法
   * GET https://note.115.com/api/2.0/api.php?ac=search
   * :payload:
   * - q: str 💡 搜索词
   * - start: int = 0          💡 开始索引，从 0 开始
   * - limit: int = 1150       💡 最多返回数量
   * - count: int = <default>
   * - cid: int = 0            💡 分类 id
   * - has_picknews: 0 | 1 = 1 💡 是否显示 id 为负数的分类
   * - create_time1: str = <default>
   * - create_time2: str = <default>
   * - start_time: str = <default>    💡 开始日期，格式为 YYYY-MM-DD
   * - end_time: str = <default>      💡 结束日期（含），格式为 YYYY-MM-DD
   * - tag_arr: str = <default>    💡 标签文本
   * - tag_arr[]: str = <default>  💡 标签文本（多个用 "[]" 后缀）
   * - ...
   * - tag_arr[0]: str = <default> 💡 标签文本（多个用 "[0]","[1]",... 后缀）
   * - tag_arr[1]: str = <default> 💡 标签文本
   * - ...
   */
  async noteSearch(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/2.0/api.php`, base_url: baseUrl });
    if (typeof payload === "string") payload = { q: payload };
    if (typeof payload !== "object" || payload === null) payload = { q: payload };
    return this.request(api, { data: payload });
    return this.request(api, { params: payload });
  },
  /**
   * 修改记录的分类
   * POST https://note.115.com/?ct=note&ac=update_note_cate
   * :payload:
   * - cid: int 💡 分类 id
   * - nid: int | str 💡 记录 id，多个用逗号 "," 隔开
   */
  async noteSetCate(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "note", ac: "update_note_cate" } });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 修改记录的分类
   * POST https://note.115.com/api/2.0/api.php?ac=set_note_cate
   * :payload:
   * - cid: int 💡 分类 id
   * - nid: int | str 💡 记录 id，多个用逗号 "," 隔开
   */
  async noteSetCate2(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/2.0/api.php`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 修改记录的标签
   * POST https://note.115.com/api/2.0/api.php?ac=set_tag
   * :payload:
   * - nid: int    💡 记录 id
   * - tags: str   💡 标签文本
   * - tags[]: str 💡 标签文本（多个用 "[]" 后缀）
   * - ...
   * - tags[0]: str 💡 标签文本（多个用 "[0]","[1]",... 后缀）
   * - tags[1]: str 💡 标签文本
   * - ...
   * - has_picknews: 0 | 1 = <default>
   */
  async noteSetTag(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/2.0/api.php`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 上传标签，返回标签并提供颜色
   * POST https://note.115.com/api/2.0/api.php?ac=get_tag_color
   * :payload:
   * - tags: str = <default>    💡 标签文本
   * - tags[]: str = <default>  💡 标签文本（多个用 "[]" 后缀）
   * - ...
   * - tags[0]: str = <default> 💡 标签文本（多个用 "[0]","[1]",... 后缀）
   * - tags[1]: str = <default> 💡 标签文本
   * - ...
   */
  async noteTagColor(this: P115ClientBase, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/2.0/api.php`, base_url: baseUrl });
    if (typeof payload === "string") payload = { tags: payload };
    if (typeof payload !== "object" || payload === null) payload = { tags: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取最近使用的标签
   * .. note::
   * 这个接口支持 GET 和 POST 请求方法
   * GET https://note.115.com/api/2.0/api.php?ac=get_latest_tags
   * :payload:
   * - q: str = ""                💡 搜索词
   * - is_return_color: 0 | 1 = 1 💡 是否返回颜色
   * - limit: int = 1150          💡 最多返回数量
   */
  async noteTagLatest(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/2.0/api.php`, base_url: baseUrl });
    if (typeof payload === "string") payload = { q: payload };
    if (typeof payload !== "object" || payload === null) payload = { q: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取记录的列表展示的配置(目前只有【每页数量设置】）
   * GET https://note.115.com/?ct=note&ac=get_user_setting
   */
  async noteUserSetting(this: P115ClientBase, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "note", ac: "get_user_setting" } });
    return this.request(api);
  },
  /**
   * 修改记录的列表展示的配置
   * POST https://note.115.com/?ct=note&ac=set_user_setting
   * :payload:
   * - note_page_size: 20 | 25 | 50 | 100 💡 每页数量设置
   */
  async noteUserSettingSet(this: P115ClientBase, baseUrl = "https://note.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "note", ac: "set_user_setting" } });
    if (typeof payload !== "object" || payload === null) payload = { note_page_size: payload };
    return this.request(api, { method: "POST", data: payload });
  }
};
