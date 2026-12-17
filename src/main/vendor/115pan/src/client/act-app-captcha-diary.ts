import { completeUrl } from "../util.ts";
import type { ClientBase } from "../client-base.ts";

type P115ClientBase = ClientBase;

export const activityAppCaptchaDiaryMethods = {

  // ========== Activity API ==========


  /**
   * 采纳助愿
   * POST https://act.115.com/api/1.0/web/1.0/act2024xys/adopt
   * :payload:
   * - did: str 💡 许愿的 id
   * - aid: int | str 💡 助愿的 id
   * - to_cid: int = <default> 💡 助愿中的分享链接转存到你的网盘中目录的 id
   */
  async actXysAdopt(this: P115ClientBase, payload: Record<string, any>, app = "web", baseUrl = "https://act.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/act2024xys/adopt`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },

  /**
   * 创建助愿（如果提供 file_ids，则会创建一个分享链接）
   * POST https://act.115.com/api/1.0/web/1.0/act2024xys/aid_desire
   * :payload:
   * - id: str 💡 许愿 id
   * - content: str 💡 助愿文本，不少于 5 个字，不超过 500 个字
   * - images: int | str = <default> 💡 图片文件在你的网盘的 id，多个用逗号 "," 隔开
   * - file_ids: int | str = <default> 💡 文件在你的网盘的 id，多个用逗号 "," 隔开
   */
  async actXysAidDesire(this: P115ClientBase, payload: Record<string, any>, app = "web", baseUrl = "https://act.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/act2024xys/aid_desire`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },

  /**
   * 删除助愿
   * POST https://act.115.com/api/1.0/web/1.0/act2024xys/del_aid_desire
   * :payload:
   * - ids: int | str 💡 助愿的 id，多个用逗号 "," 隔开
   */
  async actXysAidDesireDel(this: P115ClientBase, payload: number | string | Record<string, any>, app = "web", baseUrl = "https://act.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/act2024xys/del_aid_desire`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { ids: payload };
    return this.request(api, { method: "POST", data: payload });
  },

  /**
   * 获取许愿的助愿列表
   * GET https://act.115.com/api/1.0/web/1.0/act2024xys/desire_aid_list
   * :payload:
   * - id: str         💡 许愿的 id
   * - start: int = 0  💡 开始索引
   * - page: int = 1   💡 第几页
   * - limit: int = 10 💡 分页大小
   * - sort: int | str = <default> 💡 排序
   */
  async actXysDesireAidList(this: P115ClientBase, payload: string | Record<string, any>, app = "web", baseUrl = "https://act.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/act2024xys/desire_aid_list`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    return this.request(api, { params: payload });
  },

  /**
   * 获取许愿树活动的信息
   * GET https://act.115.com/api/1.0/web/1.0/act2024xys/get_act_info
   */
  async actXysGetActInfo(this: P115ClientBase, app = "web", baseUrl = "https://act.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/act2024xys/get_act_info`, base_url: baseUrl });
    return this.request(api);
  },

  /**
   * 获取的许愿信息
   * GET https://act.115.com/api/1.0/web/1.0/act2024xys/get_desire_info
   * :payload:
   * - id: str 💡 许愿的 id
   */
  async actXysGetDesireInfo(this: P115ClientBase, payload: string | Record<string, any>, app = "web", baseUrl = "https://act.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/act2024xys/get_desire_info`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    return this.request(api, { params: payload });
  },

  /**
   * 首页的许愿树（随机刷新 15 条）
   * GET https://act.115.com/api/1.0/web/1.0/act2024xys/home_list
   */
  async actXysHomeList(this: P115ClientBase, app = "web", baseUrl = "https://act.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/act2024xys/home_list`, base_url: baseUrl });
    return this.request(api);
  },

  /**
   * 我的助愿列表
   * GET https://act.115.com/api/1.0/web/1.0/act2024xys/my_aid_desire
   * :payload:
   * - type: 0 | 1 | 2 = 0 💡 类型
   * - 0: 全部
   * - 1: 进行中
   * - 2: 已实现
   * - start: int = 0  💡 开始索引
   * - page: int = 1   💡 第几页
   * - limit: int = 10 💡 分页大小
   */
  async actXysMyAidDesire(this: P115ClientBase, payload: number | string | Record<string, any> = 0, app = "web", baseUrl = "https://act.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/act2024xys/my_aid_desire`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { type: payload };
    return this.request(api, { params: payload });
  },

  /**
   * 我的许愿列表
   * GET https://act.115.com/api/1.0/web/1.0/act2024xys/my_desire
   * :payload:
   * - type: 0 | 1 | 2 = 0 💡 类型
   * - 0: 全部
   * - 1: 进行中
   * - 2: 已实现
   * - start: int = 0  💡 开始索引
   * - page: int = 1   💡 第几页
   * - limit: int = 10 💡 分页大小
   */
  async actXysMyDesire(this: P115ClientBase, payload: number | string | Record<string, any> = 0, app = "web", baseUrl = "https://act.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/act2024xys/my_desire`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { type: payload };
    return this.request(api, { params: payload });
  },

  /**
   * 创建许愿
   * POST https://act.115.com/api/1.0/web/1.0/act2024xys/wish
   * :payload:
   * - content: str 💡 许愿文本，不少于 5 个字，不超过 500 个字
   * - rewardSpace: int = 5 💡 奖励容量，单位是 GB
   * - images: int | str = <default> 💡 图片文件在你的网盘的 id，多个用逗号 "," 隔开
   */
  async actXysWish(this: P115ClientBase, payload: string | Record<string, any>, app = "web", baseUrl = "https://act.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/act2024xys/wish`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { content: payload };
    return this.request(api, { method: "POST", data: payload });
  },

  /**
   * 删除许愿
   * POST https://act.115.com/api/1.0/web/1.0/act2024xys/del_wish
   * :payload:
   * - ids: str 💡 许愿的 id，多个用逗号 "," 隔开
   */
  async actXysWishDel(this: P115ClientBase, payload: string | Record<string, any>, app = "web", baseUrl = "https://act.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/act2024xys/del_wish`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { ids: payload };
    return this.request(api, { method: "POST", data: payload });
  },


  // ========== App API ==========


  /**
   * 获取地区编码列表
   * GET https://cdnres.115.com/my/m_r/setting_new/js/ylmf_area.js
   * .. note::
   * 可以作为 ``staticmethod`` 使用
   */
  async appAreaList(this: P115ClientBase, baseUrl = "https://cdnres.115.com"): Promise<any> {
    const api = completeUrl({ path: `/my/m_r/setting_new/js/ylmf_area.js`, base_url: baseUrl });
  },

  /**
   * 获取 RSA 加密公钥，用于某些情况下的加密
   * GET https://passportapi.115.com/app/1.0/web/1.0/login/getKey
   * .. note::
   * 可以作为 ``staticmethod`` 使用
   * 返回的公钥是签名证书，并经过 BASE64 处理，可用下面步骤还原
   * .. code::
   * from base64 import b64decode
   * from p115client import P115Client
   * resp = P115Client.app_publick_key()
   * perm = b64decode(resp["data"]["key"])
   * # pip install pycryptodome
   * from Crypto.PublicKey import RSA
   * pubkey = RSA.import_key(perm)
   * print(repr(pubkey))
   */
  async appPublickKey(this: P115ClientBase, app = "web", baseUrl = "https://passportapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/app/1.0/${app}/1.0/login/getKey`, base_url: baseUrl });
  },

  /**
   * 获取当前各平台最新版 115 app 下载链接
   * GET https://appversion.115.com/1.0/web/1.0/api/chrome
   * .. note::
   * 可以作为 ``staticmethod`` 使用
   */
  async appVersionList(this: P115ClientBase, baseUrl = "https://appversion.115.com"): Promise<any> {
    const api = completeUrl({ path: `/1.0/web/1.0/api/chrome`, base_url: baseUrl });
  },

  /**
   * 获取当前各平台最新版 115 app 下载链接
   * GET https://appversion.115.com/1.0/web/1.0/api/getMultiVer
   * .. note::
   * 可以作为 ``staticmethod`` 使用
   */
  async appVersionList2(this: P115ClientBase, baseUrl = "https://appversion.115.com"): Promise<any> {
    const api = completeUrl({ path: `/1.0/web/1.0/api/getMultiVer`, base_url: baseUrl });
  },


  // ========== Captcha API ==========


  /**
   * 返回一张包含 10 个汉字的图片，包含验证码中 4 个汉字（有相应的编号，从 0 到 9，计数按照从左到右，从上到下的顺序）
   * GET https://captchaapi.115.com/?ct=index&ac=code&t=all
   */
  async captchaAll(this: P115ClientBase, baseUrl = "https://captchaapi.115.com"): Promise<any> {
    const api = complete_url(base_url=base_url, query={"ct": "index", "ac": "code", "t": "all"});
    return this.request(api);
  },

  /**
   * 更新验证码，并获取图片数据（含 4 个汉字）
   * GET https://captchaapi.115.com/?ct=index&ac=code
   */
  async captchaCode(this: P115ClientBase, baseUrl = "https://captchaapi.115.com"): Promise<any> {
    const api = complete_url(base_url=base_url, query={"ct": "index", "ac": "code"});
    return this.request(api);
  },

  /**
   * 获取验证码的签名字符串
   * GET https://captchaapi.115.com/?ac=code&t=sign
   */
  async captchaSign(this: P115ClientBase, baseUrl = "https://captchaapi.115.com"): Promise<any> {
    const api = complete_url(base_url=base_url, query={"ac": "code", "t": "sign"});
    return this.request(api);
  },

  /**
   * 10 个汉字单独的图片，包含验证码中 4 个汉字，编号从 0 到 9
   * GET https://captchaapi.115.com/?ct=index&ac=code&t=single
   * :payload:
   * - id: int = 0
   */
  async captchaSingle(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://captchaapi.115.com"): Promise<any> {
    const api = complete_url(base_url=base_url, query={"ct": "index", "ac": "code", "t": "single"});
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    return this.request(api);
  },

  /**
   * 提交验证码
   * POST https://webapi.115.com/user/captcha
   * :payload:
   * - code: int | str 💡 从 0 到 9 中选取 4 个数字的一种排列
   * - sign: str = <default>     💡 来自 `captcha_sign` 接口的响应
   * - ac: str = "security_code" 💡 默认就行，不要自行决定
   * - type: str = "web"         💡 默认就行，不要自行决定
   * - ctype: str = "web"        💡 需要和 type 相同
   * - client: str = "web"       💡 需要和 type 相同
   */
  async captchaVerify(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/user/captcha`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { code: payload };
    const data: Record<string, any> = {
      ac: "security_code",
      type: "web",
      ctype: "web",
      client: "web",
      ...payload,
    };
    if (!("sign" in data)) {
      const signResp = await (this as any).captchaSign();
      data["sign"] = signResp?.["sign"] ?? signResp?.["data"]?.["sign"] ?? "";
    }
    return this.request(api, { method: "POST", data });
  },


  // ========== Diary API ==========


  /**
   * 新建日记
   * POST https://life.115.com/api/1.0/web/1.0/diary/add
   * :payload:
   * - form[content]: str 💡 内容
   * - form[subject]: int | str = <default> 💡 标题
   * - form[user_time]: int | float = <default> 💡 时间戳，单位是秒
   * - form[weather]: int = <default> 💡 天气
   * - form[mood]: int = <default> 💡 心情
   * - form[moods]: int | str = <default> 💡 心情，多个用逗号 "," 隔开
   * - form[tags][]: str = <default> 💡 标签
   * - ...
   * - form[tags][0]: str = <default> 💡 标签
   * - ...
   * - form[index_image] = <default> 💡 封面图片链接
   * - form[address]: str = <default>           💡 地点
   * - form[location]: str = <default>          💡 地名
   * - form[longitude]: float | str = <default> 💡 经度
   * - form[latitude]: float | str = <default>  💡 纬度
   * - form[mid]: str = <default>               💡 位置编码
   * - form[maps]: list[dict] = <default>       💡 多个地图位置
   * - form[maps][0][address]: str = <default>
   * - form[maps][0][location]: str = <default>
   * - form[maps][0][latitude]: float | str = <default>
   * - form[maps][0][longitude] float | str = <default>
   * - form[maps][0][mid]: str = <default>
   * - ...
   */
  async diaryAdd(this: P115ClientBase, payload: string | Record<string, any>, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/diary/add` });
    return this.request(api, { method: "POST", data: payload });
  },

  /**
   * 删除日记
   * POST https://life.115.com/api/1.0/web/1.0/diary/delete
   * :payload:
   * - diary_id: int | str 💡 日记 id
   */
  async diaryDel(this: P115ClientBase, payload: number | string | Record<string, any>, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/diary/delete` });
    if (typeof payload !== "object" || payload === null) payload = { diary_id: payload };
    return this.request(api, { method: "POST", data: payload });
  },

  /**
   * 获取日记详情
   * GET https://life.115.com/api/1.0/web/1.0/diary/detail
   * :payload:
   * - diary_id: int | str 💡 日记 id
   * - format: str = html
   */
  async diaryDetail(this: P115ClientBase, payload: number | string | Record<string, any>, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/diary/detail` });
    if (typeof payload !== "object" || payload === null) payload = { diary_id: payload };
    return this.request(api, { params: payload });
  },

  /**
   * 获取日记详情
   * GET https://life.115.com/api/1.0/web/1.0/life/diarydetail
   * :payload:
   * - diary_id: int | str 💡 日记 id
   * - format: str = html
   */
  async diaryDetail2(this: P115ClientBase, payload: number | string | Record<string, any>, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/life/diarydetail` });
    if (typeof payload !== "object" || payload === null) payload = { diary_id: payload };
    return this.request(api, { params: payload });
  },

  /**
   * 修改日记
   * POST https://life.115.com/api/1.0/web/1.0/diary/edit
   * :payload:
   * - form[diary_id]: str 💡 日记 id
   * - form[content]: str = <default> 💡 内容
   * - form[subject]: int | str = <default> 💡 标题
   * - form[user_time]: int | float = <default> 💡 时间戳，单位是秒
   * - form[weather]: int = <default> 💡 天气
   * - form[mood]: int = <default> 💡 心情
   * - form[moods]: int | str = <default> 💡 心情，多个用逗号 "," 隔开
   * - form[tags][]: str = <default> 💡 标签
   * - ...
   * - form[tags][0]: str = <default> 💡 标签
   * - ...
   * - form[index_image] = <default> 💡 封面图片链接
   * - form[address]: str = <default>           💡 地点
   * - form[location]: str = <default>          💡 地名
   * - form[longitude]: float | str = <default> 💡 经度
   * - form[latitude]: float | str = <default>  💡 纬度
   * - form[mid]: str = <default>               💡 位置编码
   * - form[maps]: list[dict] = <default>       💡 多个地图位置
   * - form[maps][0][address]: str = <default>
   * - form[maps][0][location]: str = <default>
   * - form[maps][0][latitude]: float | str = <default>
   * - form[maps][0][longitude] float | str = <default>
   * - form[maps][0][mid]: str = <default>
   * - ...
   */
  async diaryEdit(this: P115ClientBase, payload: Record<string, any>, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/diary/edit` });
    return this.request(api, { method: "POST", data: payload });
  },

  /**
   * 获取日记可选项（例如天气、心情等）的取值集合
   * GET https://life.115.com/api/1.0/web/1.0/diary/get_diary_config
   */
  async diaryGetConfig(this: P115ClientBase, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/diary/get_diary_config` });
    return this.request(api);
  },

  /**
   * 获取最近使用过的标签列表
   * GET https://life.115.com/api/1.0/web/1.0/diary/getlatesttags
   * :payload:
   * - q: str = "" 💡 筛选关键词
   * - color: 0 | 1 = <default>
   * - limit: int = <default> 💡 最多返回数量，⚠️ 这个参数似乎无效
   */
  async diaryGetLatestTags(this: P115ClientBase, payload: number | string | Record<string, any>, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/diary/getlatesttags` });
    if (typeof payload !== "object" || payload === null) payload = { limit: payload };
    if (typeof payload !== "object" || payload === null) payload = { q: payload };
    return this.request(api, { params: payload });
  },

  /**
   * 获取标签的颜色
   * POST https://life.115.com/api/1.0/web/1.0/diary/gettagcolor
   * :payload:
   * - tags: str 💡 标签文本
   * - tags[]: str
   * - ...
   * - tags[0]: str
   * - tags[1]: str
   * - ...
   */
  async diaryGetTagColor(this: P115ClientBase, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/diary/gettagcolor` });
    return this.request(api, { method: "POST", data: payload });
  },

  /**
   * 获取日记列表，此接口是对 `life_glist` 的封装
   * :payload:
   * - start: int = 0 💡 开始索引，从 0 开始
   * - limit: int = <default> 💡 分页大小
   * - only_public: 0 | 1 = <default>
   * - msg_note: 0 | 1 = <default>
   * - option: 0 | 1 = <default>
   */
  async diaryList(this: P115ClientBase, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    if (typeof payload !== "object" || payload === null) payload = { start: payload };
  },

  /**
   * 搜索日记
   * GET https://life.115.com/api/1.0/web/1.0/diary/search
   * :payload:
   * - q: str 💡 关键词
   * - start: int = 0 💡 开始索引，从 0 开始
   * - limit: int = <default> 💡 分页大小
   * - display_list: 0 | 1 = <default>
   */
  async diarySearch(this: P115ClientBase, payload: string | Record<string, any>, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/diary/search` });
    if (typeof payload !== "object" || payload === null) payload = { q: payload };
    return this.request(api, { params: payload });
  },

  /**
   * 设置日记标签
   * POST https://life.115.com/api/1.0/web/1.0/diary/settag
   * :payload:
   * - diary_id: int | str 💡 日记 id
   * - tags: str
   * - tags[]: str
   * - ...
   * - tags[0]: str
   * - tags[1]: str
   * - ...
   */
  async diarySettag(this: P115ClientBase, payload: Record<string, any>, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/diary/settag` });
    return this.request(api, { method: "POST", data: payload });
  },

  /**
   * 切换日记的置顶状态，此接口是对 `life_set_top` 的封装
   * .. attention::
   * 这个接口会自动切换日记的置顶状态，但不支持手动指定是否置顶，只是在置顶和不置顶间来回切换。
   * :payload:
   * - relation_id: int | str 💡 日记 id
   */
  async diarySettop(this: P115ClientBase, payload: number | string | Record<string, any>, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    if (typeof payload !== "object" || payload === null) payload = { relation_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { relation_id: payload };
  }
};
