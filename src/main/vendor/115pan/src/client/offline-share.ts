import { completeUrl, shareExtractPayload } from "../util.ts";
import type { ClientBase } from "../client-base.ts";

type P115ClientBase = ClientBase;

export const offlineShareMethods = {

  // ========== Offline Download API ==========

  /**

   */
  async OfflineWebRequest(this: P115ClientBase, payload: Record<string, any> = {}, baseUrl = "https://lixian.115.com"): Promise<any> {
    const api = completeUrl({ path: `/web/lixian/`, base_url: baseUrl });
  },
  /**

   */
  async OfflineLixianRequest(this: P115ClientBase, payload: Record<string, any> = {}, baseUrl = "https://lixian.115.com"): Promise<any> {
    const api = completeUrl({ path: `/lixian/`, base_url: baseUrl });
  },
  /**

   */
  async OfflineLixiansspRequest(this: P115ClientBase, payload: Record<string, any> = {}, baseUrl = "https://lixian.115.com"): Promise<any> {
    const api = completeUrl({ path: `/lixianssp/`, base_url: baseUrl });
  },
  /**

   */
  async OfflineRequest(this: P115ClientBase, payload: Record<string, any> = {}, baseUrl = "https://lixian.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**

   */
  async offlineAddTorrent(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://lixian.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 添加一个种子作为离线任务
   * POST https://lixian.115.com/lixianssp/?ac=add_task_bt
   * .. note::
   * `client.offline_add_torrent(info_hash)` 相当于 `client.offline_add_url(f"magnet:?xt=urn:btih:{info_hash}")`
   * 但此接口的优势是允许选择要下载的文件
   * :payload:
   * - info_hash: str 💡 种子文件的 info_hash
   * - wanted: str = <default> 💡 选择文件进行下载（是数字索引，从 0 开始计数，用 "," 分隔）
   * - savepath: str = <default> 💡 保存到 `wp_path_id` 对应目录下的相对路径
   * - wp_path_id: int | str = <default> 💡 保存到目录的 id
   */
  async offlineAddTorrent(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://lixian.115.com"): Promise<any> {
    if (typeof payload === "string") payload = { info_hash: payload };
    if (typeof payload !== "object" || payload === null) payload = { info_hash: payload };
  },
  /**
   * 添加一个离线任务
   * POST https://lixian.115.com/lixianssp/?ac=add_task_url
   * :payload:
   * - url: str 💡 链接，支持HTTP、HTTPS、FTP、磁力链和电驴链接
   * - savepath: str = <default> 💡 保存到目录下的相对路径
   * - wp_path_id: int | str = <default> 💡 保存到目录的 id
   */
  async offlineAddUrl(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://lixian.115.com"): Promise<any> {
    if (typeof payload === "string") payload = { url: payload };
    if (typeof payload !== "object" || payload === null) payload = { url: payload };
  },
  /**

   */
  async offlineAddUrls(this: P115ClientBase, baseUrl = "https://lixian.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 添加一组离线任务
   * POST https://lixian.115.com/lixianssp/?ac=add_task_urls
   * :payload:
   * - url: str    💡 链接，支持HTTP、HTTPS、FTP、磁力链和电驴链接
   * - url[0]: str 💡 链接，支持HTTP、HTTPS、FTP、磁力链和电驴链接
   * - url[1]: str
   * - ...
   * - savepath: str = <default> 💡 保存到目录下的相对路径
   * - wp_path_id: int | str = <default> 💡 保存到目录的 id
   */
  async offlineAddUrls(this: P115ClientBase, baseUrl = "https://lixian.115.com"): Promise<any> {
    if (typeof payload === "string") payload = { id: payload };
  },
  /**

   */
  async offlineClear(this: P115ClientBase, baseUrl = "https://lixian.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 清空离线任务列表
   * POST https://lixian.115.com/lixian/?ac=task_clear
   * :payload:
   * - flag: int = 0 💡 标识，用于对应某种情况
   * - 0: 已完成
   * - 1: 全部
   * - 2: 已失败
   * - 3: 进行中
   * - 4: 已完成+删除源文件
   * - 5: 全部+删除源文件
   */
  async offlineClear(this: P115ClientBase, baseUrl = "https://lixian.115.com"): Promise<any> {
    if (typeof payload !== "object" || payload === null) payload = { flag: payload };
  },
  /**
   * 获取当前默认的离线下载到的目录信息（可能有多个）
   * GET https://webapi.115.com/offine/downpath
   */
  async offlineDownloadPath(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/offine/downpath`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 设置默认选择的离线下载到的目录信息
   * POST https://webapi.115.com/offine/downpath
   * :payload:
   * - file_id: int | str 💡 目录 id
   */
  async offlineDownloadPathSet(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/offine/downpath`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**

   */
  async offlineList(this: P115ClientBase, baseUrl = "https://lixian.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 获取当前的离线任务列表
   * GET https://lixian.115.com/lixian/?ac=task_lists
   * :payload:
   * - page: int = 1
   * - page_size: int = 30
   * - stat: int = <default> 💡 已知：9:已失败 11:已完成 12:进行中
   */
  async offlineList(this: P115ClientBase, baseUrl = "https://lixian.115.com"): Promise<any> {
    if (typeof payload !== "object" || payload === null) payload = { page: payload };
  },
  /**

   */
  async offlineQuotaInfo(this: P115ClientBase, baseUrl = "https://lixian.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 获取当前离线配额信息（简略）
   * GET https://lixian.115.com/lixian/?ac=get_quota_info
   */
  async offlineQuotaInfo(this: P115ClientBase, baseUrl = "https://lixian.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 获取当前离线配额信息（详细）
   * GET https://lixian.115.com/lixian/?ac=get_quota_package_array
   */
  async offlineQuotaPackageArray(this: P115ClientBase, baseUrl = "https://lixian.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 获取当前离线配额信息（详细）
   * GET https://lixian.115.com/lixian/?ac=get_quota_package_info
   */
  async offlineQuotaPackageInfo(this: P115ClientBase, baseUrl = "https://lixian.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**

   */
  async offlineRemove(this: P115ClientBase, baseUrl = "https://lixian.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 删除一组离线任务（无论是否已经完成）
   * POST https://lixian.115.com/lixian/?ac=task_del
   * :payload:
   * - hash[0]: str
   * - hash[1]: str
   * - ...
   * - flag: 0 | 1 = <default> 💡 是否删除源文件
   */
  async offlineRemove(this: P115ClientBase, baseUrl = "https://lixian.115.com"): Promise<any> {
    if (typeof payload === "string") payload = { id: payload };
  },
  /**
   * 重试用户云下载任务
   * POST https://lixian.115.com/lixian/?ac=restart
   * :payload:
   * - info_hash: str 💡 待重试任务的 info_hash
   */
  async offlineRestart(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://lixian.115.com"): Promise<any> {
    if (typeof payload === "string") payload = { info_hash: payload };
    if (typeof payload !== "object" || payload === null) payload = { info_hash: payload };
  },
  /**
   * 获取 sign 和 time 字段（各个添加任务的接口需要），以及其它信息
   * GET https://115.com/?ct=offline&ac=space
   */
  async offlineSign(this: P115ClientBase, baseUrl = "https://115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "offline", ac: "space" } });
    return this.request(api);
  },
  /**
   * 获取 sign 和 time 字段（各个添加任务的接口需要）
   * GET https://proapi.115.com/android/files/offlinesign
   */
  async offlineSignApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/offlinesign`, base_url: baseUrl, app: app });
    return this.request(api);
  },
  /**
   * 获取当前正在运行的离线任务数
   * GET https://lixian.115.com/lixian/?ac=get_task_cnt
   * :payload:
   * - flag: int = 0
   */
  async offlineTaskCnt(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://lixian.115.com"): Promise<any> {
    if (typeof payload !== "object" || payload === null) payload = { flag: payload };
  },
  /**
   * 获取当前各种类型任务的计数
   * GET https://lixian.115.com/lixian/?ac=get_task_cnt
   * :payload:
   * - stat: int = 0 💡 这个参数似乎没什么作用
   */
  async offlineTaskCount(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://lixian.115.com"): Promise<any> {
    if (typeof payload !== "object" || payload === null) payload = { stat: payload };
  },
  /**

   */
  async offlineTorrentInfo(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://lixian.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 查看种子的文件列表等信息
   * GET https://lixian.115.com/lixian/?ac=torrent
   * :payload:
   * - sha1: str
   */
  async offlineTorrentInfo(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://lixian.115.com"): Promise<any> {
    if (typeof payload === "string") payload = { sha1: payload };
    if (typeof payload !== "object" || payload === null) payload = { sha1: payload };
  },
  /**
   * 获取当前的种子上传到的目录，当你添加种子任务后，这个种子会在此目录中保存
   * GET https://lixian.115.com/lixian/?ac=get_id
   * :payload:
   * - torrent: int = 1
   */
  async offlineUploadTorrentPath(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://lixian.115.com"): Promise<any> {
    if (typeof payload !== "object" || payload === null) payload = { torrent: payload };
  },

  // ========== Photo API ==========

  /**
   * 获取相册信息
   * GET https://webapi.115.com/photo/album
   * :payload:
   * - album_id: int | str 💡 相册 id，如果为 -1，则是【默认加密相册】
   */
  async photoAlbum(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/album`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { album_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { album_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 新建相册
   * POST https://webapi.115.com/photo/albumadd
   * :payload:
   * - album_name: str = <default> 💡 相册名称
   * - album_desc: str = <default> 💡 相册描述
   * - is_secret: 0 | 1 = <default> 💡 是否加密
   */
  async photoAlbumAdd(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/albumadd`, base_url: baseUrl });
    if (typeof payload === "string") payload = { album_name: payload };
    if (typeof payload !== "object" || payload === null) payload = { album_name: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取相册分组
   * GET https://webapi.115.com/photo/albumgroup
   * :payload:
   * - home_page: 0 | 1 = 1
   * - limit: int = 100
   */
  async photoAlbumGroup(this: P115ClientBase, payload: Record<string, any> = {}, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/albumgroup`, base_url: baseUrl });
    return this.request(api, { params: payload });
  },
  /**
   * 获取相册列表
   * GET https://webapi.115.com/photo/albumlist
   * :payload:
   * - offset: int = 0   💡 开始索引，从 0 开始
   * - limit: int = 9999 💡 最多返回数量
   * - album_type: int = 1💡 相册类型。已知：
   * - 1: 个人相册
   * - 5: 应用相册
   * - 6: 加密相册
   */
  async photoAlbumList(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/albumlist`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 更新相册
   * POST https://webapi.115.com/photo/album
   * :payload:
   * - album_id: int | str 💡 相册 id，如果为 -1，则是【默认加密相册】
   * - album_name: str = <default> 💡 相册名称
   * - album_desc: str = <default> 💡 相册描述
   * - album_state: 0 | 1 = <default> 💡 是否删除：0:保留 1:删除
   * - is_secret: 0 | 1 = <default> 💡 是否加密
   */
  async photoAlbumUpdate(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/album`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 图片到相册的关联
   * POST https://webapi.115.com/photo/photo
   * .. note::
   * 虽然被认为是图片的格式很多（你可以用这个方法 `client.fs_files_second_type({"type": 2})` 获得网盘中的所有图片格式），但仅支持以下格式图片添加到相册：jpg,jpeg,png,gif,svg,webp,heic,bmp,dng
   * .. caution::
   * 目前好像仅支持把图片添加到相册，却不支持从中移除
   * :payload:
   * - to_album_id: int | str 💡 相册 id，如果为 -1，则添加到【默认加密相册】
   * - file_ids: int | str 💡 文件 id，多个用逗号 "," 隔开
   * - action: str = "addtoalbum" 💡 动作。"addtoalbum":添加到相册
   */
  async photoBind(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/photo`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取图片列表
   * GET https://webapi.115.com/photo/photolist
   * :payload:
   * - offset: int = 0   💡 开始索引，从 0 开始
   * - limit: int = 1150 💡 最多返回数量
   * - album_id: int | str = <default> 💡 相册 id。如果为 -1，则是【默认加密相册】；如果不指定，则是所有相册
   * - key_word: str = <default>
   * - type: int = <default>
   * - tr: str = <default> 💡 时间线，是一个日期，格式为 YYYYMMDD
   * - order: str = <default> 💡 排序依据，例如 "add_time"
   * - is_asc: 0 | 1 = <default> 💡 是否升序排列
   */
  async photoList(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/photolist`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取共享相册信息
   * GET https://webapi.115.com/photo/sharealbum
   * :payload:
   * - album_id: int | str 💡 相册 id
   */
  async photoSharealbum(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/sharealbum`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { album_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { album_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 新建共享相册
   * POST https://webapi.115.com/photo/sharealbumadd
   * :payload:
   * - album_name: str = <default> 💡 相册名称
   * - album_desc: str = <default> 💡 相册描述
   */
  async photoSharealbumAdd(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/sharealbumadd`, base_url: baseUrl });
    if (typeof payload === "string") payload = { album_name: payload };
    if (typeof payload !== "object" || payload === null) payload = { album_name: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取共享相册列表
   * GET https://webapi.115.com/photo/sharealbumlist
   * :payload:
   * - offset: int = 0   💡 开始索引，从 0 开始
   * - limit: int = 1150 💡 最多返回数量
   * - is_asc: 0 | 1 = <default> 💡 是否升序排列
   * - order: str = <default> 💡 排序依据，例如 "update_time"
   */
  async photoSharealbumList(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/sharealbumlist`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取共享相册的成员用户列表
   * GET https://webapi.115.com/photo/sharealbummember
   * :payload:
   * - album_id: int | str = <default> 💡 相册 id
   * - order: str = <default> 💡 排序依据，例如 "join_time"
   * - is_asc: 0 | 1 = <default> 💡 是否升序排列
   */
  async photoSharealbumMember(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/sharealbummember`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { album_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取共享相册的操作记录列表
   * GET https://webapi.115.com/photo/sharealbumrecordlist
   * :payload:
   * - offset: int = 0     💡 开始索引，从 0 开始
   * - limit: int = 1150   💡 最多返回数量
   * - album_id: int | str = <default> 💡 相册 id
   */
  async photoSharealbumRecordList(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/sharealbumrecordlist`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 在共享相册中增加或删除 1 条记录
   * POST https://webapi.115.com/photo/sharealbumrecord
   * :payload:
   * - album_id: int | str 💡 相册 id
   * - action: "add" | "del" 💡 操作。"add":添加记录 "del":删除记录
   * - record_id: int | str = <default> 💡 记录 id
   * - record_content: str = <default> 💡 记录的描述文本
   * - file_ids: int | str = <default> 💡 记录关联的（在网盘中的）文件 id，多个用逗号 "," 隔开
   */
  async photoSharealbumRecordUpdate(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/sharealbumrecord`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 更新共享相册
   * POST https://webapi.115.com/photo/sharealbum
   * :payload:
   * - album_id: int | str 💡 相册 id
   * - album_name: str = <default>  💡 相册名称
   * - album_desc: str = <default>  💡 相册描述
   * - album_cover: str = <default> 💡 相册封面，图片的 sha1 值
   * - album_state: 0 | 1 = <default> 💡 是否删除：0:保留 1:删除
   * - is_top: 0 | 1 = <default> 💡 是否置顶
   * - user_nick_name: str = <default> 💡 用户昵称
   */
  async photoSharealbumUpdate(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/sharealbum`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取共享相册的图片列表
   * GET https://webapi.115.com/photo/sharephotolist
   * :payload:
   * - offset: int = 0   💡 开始索引，从 0 开始
   * - limit: int = 1150 💡 最多返回数量
   * - album_id: int | str = <default> 💡 相册 id
   * - record_id: int | str = <default> 💡 操作记录 id
   * - key_word: str = <default>
   * - type: int = <default>
   * - tr: str = <default> 💡 时间线，是一个日期，格式为 YYYYMMDD
   * - order: str = <default> 💡 排序依据，例如 "add_time"
   * - is_asc: 0 | 1 = <default> 💡 是否升序排列
   */
  async photoShareList(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/sharephotolist`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 把共享相册的图片移除
   * POST https://webapi.115.com/photo/sharephoto
   * :payload:
   * - album_id: int | str 💡 相册 id
   * - photo_ids: int | str = <default> 💡 （在相册中的）图片 id，多个用逗号 "," 隔开
   */
  async photoShareRemove(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/sharephoto`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 把共享相册的图片保存到照片库
   * POST https://webapi.115.com/photo/sharephotosave
   * :payload:
   * - album_id: int | str 💡 相册 id
   * - photo_ids: int | str = <default> 💡 （在相册中的）图片 id，多个用逗号 "," 隔开
   */
  async photoShareSave(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/sharephotosave`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取共享相册的时间线列表，然后你可以通过 `client.photo_share_list` 获取对应时间线的图片列表
   * GET https://webapi.115.com/photo/sharephototimeline
   * :payload:
   * - offset: int = 0    💡 开始索引，从 0 开始
   * - limit: int = 99999 💡 最多返回数量
   * - album_id: int | str = <default> 💡 相册 id。如果为 -1，则是【默认加密相册】；如果不指定，则是所有相册
   * - key_word: str = <default>
   */
  async photoShareTimeline(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/sharephototimeline`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取时间线列表，然后你可以通过 `client.photo_list` 获取对应时间线的图片列表
   * GET https://webapi.115.com/photo/phototimeline
   * :payload:
   * - offset: int = 0    💡 开始索引，从 0 开始
   * - limit: int = 99999 💡 最多返回数量
   * - album_id: int | str = <default> 💡 相册 id。如果为 -1，则是【默认加密相册】；如果不指定，则是所有相册
   * - key_word: str = <default>
   */
  async photoTimeline(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/photo/phototimeline`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },

  // ========== Recyclebin API ==========

  /**
   * 回收站：删除或清空
   * POST https://webapi.115.com/rb/secret_del
   * .. note::
   * 只要不指定 `tid`，就会清空回收站
   * .. note::
   * 可以在设置中的【账号安全/安全密钥】页面下，关闭【文件(隐藏模式/清空删除回收站)】的按钮，就不需要传安全密钥了
   * :payload:
   * - tid: int | str = "" 💡 多个用逗号 "," 隔开
   * - password: int | str = "000000" 💡 安全密钥，是 6 位数字
   */
  async recyclebinClean(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/rb/secret_del`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { tid: payload };
    if (typeof payload !== "object" || payload === null) payload = { tid: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 回收站：删除或清空
   * POST https://webapi.115.com/rb/clean
   * .. note::
   * 如果没有指定任一 `rid`，就是清空回收站
   * .. tip::
   * 这个接口必须提供安全密钥。如果不提供，则默认使用 "000000"，在不必要的情况下，完全可以把安全密钥设为这个值
   * :payload:
   * - rid[0]: int | str
   * - rid[1]: int | str
   * - ...
   * - password: int | str = "000000" 💡 安全密钥
   */
  async recyclebinClean2(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/rb/clean`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 回收站：删除或清空
   * POST https://proapi.115.com/android/rb/secret_del
   * .. note::
   * 只要不指定 `tid`，就会清空回收站
   * .. note::
   * 可以在设置中的【账号安全/安全密钥】页面下，关闭【文件(隐藏模式/清空删除回收站)】的按钮，就不需要传安全密钥了
   * :payload:
   * - tid: int | str = "" 💡 多个用逗号 "," 隔开
   * - password: int | str = "000000" 💡 安全密钥，是 6 位数字
   * - user_id: int | str = <default> 💡 用户 id
   */
  async recyclebinCleanApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/rb/secret_del`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { tid: payload };
    if (typeof payload !== "object" || payload === null) payload = { tid: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 回收站：文件信息
   * POST https://webapi.115.com/rb/rb_info
   * :payload:
   * - rid: int | str
   */
  async recyclebinInfo(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/rb/rb_info`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { rid: payload };
    if (typeof payload !== "object" || payload === null) payload = { rid: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 回收站：列表
   * GET https://webapi.115.com/rb
   * :payload:
   * - aid: int = 7 💡 area_id
   * - 0: 会被视为 1
   * - 1: 正常文件
   * - 2: <unknown>
   * - 3: <unknown>
   * - 4: <unknown>
   * - 5: <unknown>
   * - 7: 回收站文件
   * - 9: <unknown>
   * - 12:瞬间文件
   * - 15: <unknown>
   * - 120: 彻底删除文件、简历附件
   * - <其它>: 会被视为 0
   * - cid: int | str = 0
   * - limit: int = 32
   * - offset: int = 0
   * - source: str = <default>
   */
  async recyclebinList(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/rb`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 回收站：列表
   * GET https://proapi.115.com/android/rb
   * :payload:
   * - aid: int = 7 💡 area_id
   * - 0: 会被视为 1
   * - 1: 正常文件
   * - 2: <unknown>
   * - 3: <unknown>
   * - 4: <unknown>
   * - 5: <unknown>
   * - 7: 回收站文件
   * - 9: <unknown>
   * - 12:瞬间文件
   * - 15: <unknown>
   * - 120: 彻底删除文件、简历附件
   * - <其它>: 会被视为 0
   * - cid: int | str = 0
   * - limit: int = 32
   * - offset: int = 0
   * - source: str = <default>
   */
  async recyclebinListApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/rb`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 回收站：还原
   * POST https://webapi.115.com/rb/revert
   * .. caution::
   * ⚠️ 请不要并发执行，限制在 5 万个文件和目录以内
   * :payload:
   * - rid[0]: int | str
   * - rid[1]: int | str
   * - ...
   */
  async recyclebinRevert(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/rb/revert`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 回收站：还原
   * POST https://proapi.115.com/android/rb/revert
   * .. caution::
   * ⚠️ 请不要并发执行，限制在 5 万个文件和目录以内
   * :payload:
   * - tid: int | str 💡 多个用逗号 "," 隔开
   * - user_id: int | str = <default> 💡 用户 id
   */
  async recyclebinRevertApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/rb/revert`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { tid: payload };
    if (typeof payload !== "object" || payload === null) payload = { tid: payload };
    return this.request(api, { method: "POST", data: payload });
  },

  // ========== Share API ==========

  /**
   * 访问账号列表
   * GET https://webapi.115.com/share/access_user_list
   * :payload:
   * - share_code: str
   */
  async shareAccessUserList(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/access_user_list`, base_url: baseUrl });
    if (typeof payload === "string") payload = { share_code: payload };
    if (typeof payload !== "object" || payload === null) payload = { share_code: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 激活分享
   * POST https://webapi.115.com/share/activeshare
   * :payload:
   * - share_code: str
   */
  async shareActivate(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/activeshare`, base_url: baseUrl });
    if (typeof payload === "string") payload = { share_code: payload };
    if (typeof payload !== "object" || payload === null) payload = { share_code: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 将免登录下载链接设为长期
   * POST https://webapi.115.com/share/batch_renewal_long_skip
   * .. attention::
   * 链接必须开启免登录下载，并且需年费及以上 VIP 会员
   * :payload:
   * - share_code: str
   */
  async shareBatchRenewalLongSkip(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/batch_renewal_long_skip`, base_url: baseUrl });
    if (typeof payload === "string") payload = { share_code: payload };
    if (typeof payload !== "object" || payload === null) payload = { share_code: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取分享链接的某个目录中可下载的文件的列表（只含文件，不含目录，任意深度，简略信息）
   * GET https://webapi.115.com/share/downlist
   * .. attention::
   * cid 不能为 0
   * :payload:
   * - share_code: str
   * - receive_code: str
   * - cid: int | str
   */
  async shareDownlist(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/downlist`, base_url: baseUrl });
    return this.request(api, { params: payload });
  },
  /**
   * 获取分享链接的某个目录中可下载的文件的列表（只含文件，不含目录，任意深度，简略信息）
   * GET https://proapi.115.com/app/share/downlist
   * .. attention::
   * cid 不能为 0
   * :payload:
   * - share_code: str
   * - receive_code: str
   * - cid: int | str
   */
  async shareDownlistApp(this: P115ClientBase, payload: Record<string, any>, app = "", baseUrl = "https://proapi.115.com"): Promise<any> {
     let api: string;
    api = completeUrl({ path: `/2.0/share/downlist`, base_url: baseUrl, app: app });
     api = completeUrl({ path: `/app/share/downlist`, base_url: baseUrl });
    return this.request(api, { params: payload });
  },
  /**
   * 获取分享链接中某个文件的下载链接
   * :param payload: 请求参数，如果为 int 或 str，则视为 `file_id`
   * - file_id: int | str 💡 文件 id
   * - receive_code: str  💡 接收码（也就是密码）
   * - share_code: str    💡 分享码
   * :param url: 分享链接，如果提供的话，会被拆解并合并到 `payload` 中，优先级较高
   * :param strict: 如果为 True，当目标是目录时，会抛出 IsADirectoryError 异常
   * :param app: 使用此设备的接口
   * :param async_: 是否异步
   * :param request_kwargs: 其余请求参数
   * :return: 下载链接
   */
  async shareDownloadUrl(this: P115ClientBase, payload: number | string | Record<string, any>, url = "", strict = true, app = ""): Promise<any> {
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    else payload = { ...payload };
    if (url) {
      const sharePayload = shareExtractPayload(url);
      (payload as Record<string, any>)["share_code"] = sharePayload.share_code;
      (payload as Record<string, any>)["receive_code"] = sharePayload.receive_code ?? "";
    }
    let resp: any;
    if (app === "web" || app === "desktop" || app === "harmony") {
      resp = await (this as any).shareDownloadUrlWeb(payload);
    } else {
      resp = await (this as any).shareDownloadUrlApp(payload, app);
    }
    const info = resp?.["data"];
    const file_id = (payload as Record<string, any>)["file_id"];
    if (!info) throw Object.assign(new Error(`no such id: ${file_id}, with response ${JSON.stringify(resp)}`), { code: "ENOENT" });
    const urlInfo = info["url"];
    if (strict && !urlInfo) throw Object.assign(new Error(`${file_id} is a directory, with response ${JSON.stringify(resp)}`), { code: "EISDIR" });
    return {
      url: urlInfo ? (urlInfo["url"] ?? "") : "",
      id: parseInt(info["fid"]),
      name: info["fn"],
      size: parseInt(info["fs"]),
      sha1: info["sha1"] ?? "",
      is_dir: !urlInfo,
    };
  },
  /**
   * 获取分享链接中某个文件的下载链接
   * POST https://proapi.115.com/app/share/downurl
   * :payload:
   * - file_id: int | str
   * - receive_code: str
   * - share_code: str
   */
  async shareDownloadUrlApp(this: P115ClientBase, payload: Record<string, any>, app = "", baseUrl = "https://proapi.115.com"): Promise<any> {
    let api: string;
    if (app) {
      api = completeUrl({ path: `/2.0/share/downurl`, base_url: baseUrl, app });
    } else {
      api = completeUrl({ path: `/app/share/downurl`, base_url: baseUrl });
    }
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取分享链接中某个文件的下载链接（网页版接口）
   * GET https://webapi.115.com/share/downurl
   * .. note::
   * 最大允许下载 200 MB 的文件
   * :payload:
   * - file_id: int | str
   * - receive_code: str
   * - share_code: str
   */
  async shareDownloadUrlWeb(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/downurl`, base_url: baseUrl });
    return this.request(api, { params: payload });
  },
  /**
   * 获取（自己的）分享信息
   * GET https://webapi.115.com/share/shareinfo
   * :payload:
   * - share_code: str
   */
  async shareInfo(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/shareinfo`, base_url: baseUrl });
    if (typeof payload === "string") payload = { share_code: payload };
    if (typeof payload !== "object" || payload === null) payload = { share_code: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取（自己的）分享信息
   * GET https://proapi.115.com/android/2.0/share/shareinfo
   * :payload:
   * - share_code: str
   */
  async shareInfoApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/share/shareinfo`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { share_code: payload };
    if (typeof payload !== "object" || payload === null) payload = { share_code: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 罗列（自己的）分享信息列表
   * GET https://webapi.115.com/share/slist
   * .. todo::
   * 暂时不清楚 order 有哪些取值
   * :payload:
   * - limit: int = 32
   * - offset: int = 0
   * - order: str = <default> 💡 排序依据，例如 "create_time"
   * - asc: 0 | 1 = <default> 💡 是否升序排列
   * - show_cancel_share: 0 | 1 = 0
   */
  async shareList(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/slist`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 罗列（自己的）分享信息列表
   * GET https://proapi.115.com/android/2.0/share/slist
   * :payload:
   * - limit: int = 32
   * - offset: int = 0
   */
  async shareListApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/share/slist`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 免登录下载流量配额
   * GET https://webapi.115.com/user/notlogin_dl_quota
   */
  async shareNotloginDlQuota(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/user/notlogin_dl_quota`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 免登录下载流量配额
   * GET https://proapi.115.com/android/2.0/user/notlogin_dl_quota
   */
  async shareNotloginDlQuotaApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/user/notlogin_dl_quota`, base_url: baseUrl, app: app });
    return this.request(api);
  },
  /**
   * 接收分享链接的某些文件或目录
   * POST https://webapi.115.com/share/receive
   * :payload:
   * - share_code: str
   * - receive_code: str
   * - file_id: int | str         💡 有多个时，用逗号 "," 分隔
   * - cid: int | str = <default> 💡 这是你网盘的目录 cid，如果不指定则用默认
   * - is_check: 0 | 1 = <default>
   */
  async shareReceive(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/receive`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 接收分享链接的某些文件或目录
   * POST https://proapi.115.com/android/2.0/share/receive
   * :payload:
   * - share_code: str
   * - receive_code: str
   * - file_id: int | str         💡 有多个时，用逗号 "," 分隔
   * - cid: int | str = <default> 💡 这是你网盘的目录 cid，如果不指定则用默认
   * - is_check: 0 | 1 = <default>
   */
  async shareReceiveApp(this: P115ClientBase, payload: Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/share/receive`, base_url: baseUrl, app: app });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 取消访问码
   * GET https://webapi.115.com/share/recvcode
   * :payload:
   * - share_code: str
   * - action: str = "cancel"
   */
  async shareRecvcode(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/recvcode`, base_url: baseUrl });
    if (typeof payload === "string") payload = { share_code: payload };
    if (typeof payload !== "object" || payload === null) payload = { share_code: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 取消访问码
   * GET https://proapi.115.com/android/2.0/share/recvcode
   * :payload:
   * - share_code: str
   * - action: str = "cancel"
   */
  async shareRecvcodeApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/share/recvcode`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { share_code: payload };
    if (typeof payload !== "object" || payload === null) payload = { share_code: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 创建（自己的）分享
   * POST https://webapi.115.com/share/send
   * :payload:
   * - file_ids: int | str 💡 文件列表，有多个用逗号 "," 隔开
   * - is_asc: 0 | 1 = 1 💡 是否升序排列
   * - order: str = "file_name" 💡 用某字段排序
   * - "file_name": 文件名
   * - "file_size": 文件大小
   * - "file_type": 文件种类
   * - "user_utime": 修改时间
   * - "user_ptime": 创建时间
   * - "user_otime": 上一次打开时间
   * - ignore_warn: 0 | 1 = 1 💡 忽略信息提示，传 1 就行了
   */
  async shareSend(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/send`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { file_ids: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_ids: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 创建（自己的）分享
   * POST https://proapi.115.com/android/2.0/share/send
   * :payload:
   * - file_ids: int | str 💡 文件列表，有多个用逗号 "," 隔开
   * - is_asc: 0 | 1 = 1 💡 是否升序排列
   * - order: str = "file_name" 💡 用某字段排序
   * - "file_name": 文件名
   * - "file_size": 文件大小
   * - "file_type": 文件种类
   * - "user_utime": 修改时间
   * - "user_ptime": 创建时间
   * - "user_otime": 上一次打开时间
   * - ignore_warn: 0 | 1 = 1 💡 忽略信息提示，传 1 就行了
   */
  async shareSendApp(this: P115ClientBase, payload: number | string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/share/send`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { file_ids: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_ids: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 从分享链接搜索文件或目录
   * GET https://webapi.115.com/share/search
   * .. attention::
   * 最多只能取回前 10,000 条数据，也就是 `limit + offset <= 10_000`，不过可以一次性取完
   * :payload:
   * - share_code: str    💡 分享码
   * - receive_code: str  💡 接收码（即密码）
   * - cid: int | str = 0 💡 目录 id，对应 parent_id
   * - limit: int = 32    💡 一页大小，意思就是 page_size
   * - offset: int = 0   💡 索引偏移，索引从 0 开始计算
   * - search_value: str = "." 💡 搜索文本，仅支持搜索文件名
   * - suffix: str = <default> 💡 文件后缀（扩展名），优先级高于 `type`
   * - type: int = <default>   💡 文件类型
   * - 0: 全部
   * - 1: 文档
   * - 2: 图片
   * - 3: 音频
   * - 4: 视频
   * - 5: 压缩包
   * - 6: 软件/应用
   * - 7: 书籍
   * - 99: 所有文件
   */
  async shareSearch(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/search`, base_url: baseUrl });
    return this.request(api, { params: payload });
  },
  /**
   * 检查是否可免登录下载
   * POST https://webapi.115.com/share/is_skip_login
   * :payload:
   * - share_code: str        💡 分享码
   * - receive_code: str      💡 接收码（访问密码）
   * - file_id: int | str = 1 💡 文件 id（可以随便填一个非 0 的值）
   */
  async shareSkipLoginCheck(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/is_skip_login`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 开启或关闭免登录下载
   * POST https://webapi.115.com/share/skip_login_down
   * :payload:
   * - share_code: str       💡 分享码
   * - skip_login: 0 | 1 = 1 💡 是否开启
   */
  async shareSkipLoginDown(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/skip_login_down`, base_url: baseUrl });
    if (typeof payload === "string") payload = { share_code: payload };
    if (typeof payload !== "object" || payload === null) payload = { share_code: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取分享链接中某个文件的下载链接
   * .. note::
   * 可以作为 ``staticmethod`` 使用
   * :param payload: 请求参数，如果为 int 或 str，则视为 `file_id`
   * - file_id: int | str 💡 文件 id
   * - receive_code: str  💡 接收码（访问密码）
   * - share_code: str    💡 分享码
   * :param url: 分享链接，如果提供的话，会被拆解并合并到 `payload` 中，优先级较高
   * :param strict: 如果为 True，当目标是目录时，会抛出 IsADirectoryError 异常
   * :param app: 使用此设备的接口
   * :param async_: 是否异步
   * :param request_kwargs: 其余请求参数
   * :return: 下载链接
   */
  async shareSkipLoginDownloadUrl(this: P115ClientBase, payload: number | string | Record<string, any>, url = "", strict = true, app = ""): Promise<any> {
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    else payload = { ...payload };
    if (url) {
      const sharePayload = shareExtractPayload(url);
      (payload as Record<string, any>)["share_code"] = sharePayload.share_code;
      (payload as Record<string, any>)["receive_code"] = sharePayload.receive_code ?? "";
    }
    let resp: any;
    if (app === "web" || app === "desktop" || app === "harmony") {
      resp = await (this as any).shareSkipLoginDownloadUrlWeb(payload);
    } else {
      resp = await (this as any).shareSkipLoginDownloadUrlApp(payload, app);
    }
    const info = resp?.["data"];
    const file_id = (payload as Record<string, any>)["file_id"];
    if (!info) throw Object.assign(new Error(`no such id: ${file_id}, with response ${JSON.stringify(resp)}`), { code: "ENOENT" });
    const urlInfo = info["url"];
    if (strict && !urlInfo) throw Object.assign(new Error(`${file_id} is a directory, with response ${JSON.stringify(resp)}`), { code: "EISDIR" });
    return {
      url: urlInfo ? (urlInfo["url"] ?? "") : "",
      id: parseInt(info["fid"]),
      name: info["fn"],
      size: parseInt(info["fs"]),
      sha1: info["sha1"] ?? "",
      is_dir: !urlInfo,
    };
  },
  /**
   * 获取免登录下载链接
   * POST https://proapi.115.com/app/share/skip_login_downurl
   * .. note::
   * 可以作为 ``staticmethod`` 使用
   * :payload:
   * - file_id: int | str
   * - receive_code: str
   * - share_code: str
   */
  async shareSkipLoginDownloadUrlApp(this: P115ClientBase, payload: Record<string, any>, app = "", baseUrl = "https://proapi.115.com"): Promise<any> {
    let api: string;
    if (app) {
      api = completeUrl({ path: `/2.0/share/skip_login_downurl`, base_url: baseUrl, app });
    } else {
      api = completeUrl({ path: `/app/share/skip_login_downurl`, base_url: baseUrl });
    }
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取免登录下载链接
   * POST https://webapi.115.com/share/skip_login_downurl
   * .. note::
   * 可以作为 ``staticmethod`` 使用
   * :payload:
   * - share_code: str    💡 分享码
   * - receive_code: str  💡 接收码（访问密码）
   * - file_id: int | str 💡 文件 id
   */
  async shareSkipLoginDownloadUrlWeb(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/skip_login_downurl`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 免登录下载信息
   * GET https://webapi.115.com/share/skip_login_down_first
   * :payload:
   * - share_code: str 💡 分享码
   */
  async shareSkipLoginDownFirst(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/skip_login_down_first`, base_url: baseUrl });
    if (typeof payload === "string") payload = { share_code: payload };
    if (typeof payload !== "object" || payload === null) payload = { share_code: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 流量消耗明细
   * GET https://webapi.115.com/share/skip_login_down_details
   * :payload:
   * - start_time: str = <default> 💡 开始时间，格式为 "YYYY-MM-DD hh:mm:ss"，默认为今天零点
   * - end_time: str = <default>   💡 结束时间（含），默认为明天零点
   * - share_code: str = ""        💡 分享码，如果为空则统计所有分享
   * - offset: int = 0
   * - limit: int = 32
   */
  async shareSkipLoginDownDetails(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/skip_login_down_details`, base_url: baseUrl });
    if (typeof payload === "string") payload = { id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取分享链接的某个目录中的文件和子目录的列表（包含详细信息）
   * GET https://webapi.115.com/share/snap
   * .. note::
   * 可以作为 ``staticmethod`` 使用
   * 如果是登录状态，且查看自己的分享时，则可以不提供 receive_code，而且即使还在审核中，也能获取文件列表
   * .. caution::
   * 虽然可以不登录即可获取数据，但是一旦过于频繁，会封禁 IP 一段时间
   * :payload:
   * - share_code: str
   * - receive_code: str
   * - cid: int | str = 0
   * - limit: int = 32
   * - offset: int = 0
   * - asc: 0 | 1 = <default> 💡 是否升序排列
   * - o: str = <default> 💡 用某字段排序
   * - "file_name": 文件名
   * - "file_size": 文件大小
   * - "user_ptime": 创建时间/修改时间
   */
  async shareSnap(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/snap`, base_url: baseUrl });
  },
  /**
   * 获取分享链接的某个目录中的文件和子目录的列表（包含详细信息）
   * GET https://proapi.115.com/android/2.0/share/snap
   * .. caution::
   * 这个接口必须登录使用，并且对于其它人的网盘文件，每个目录中最多获取前 1000 条（但获取自己的资源正常）
   * :payload:
   * - share_code: str
   * - receive_code: str
   * - cid: int | str = 0
   * - limit: int = 32
   * - offset: int = 0
   * - asc: 0 | 1 = <default> 💡 是否升序排列
   * - o: str = <default> 💡 用某字段排序
   * - "file_name": 文件名
   * - "file_size": 文件大小
   * - "user_ptime": 创建时间/修改时间
   */
  async shareSnapApp(this: P115ClientBase, payload: Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/share/snap`, base_url: baseUrl, app: app });
    return this.request(api, { params: payload });
  },
  /**
   * 变更（自己的）分享的配置（例如改访问密码，取消分享）
   * POST https://webapi.115.com/share/updateshare
   * :payload:
   * - share_code: str
   * - receive_code: str = <default>         💡 接收码（访问密码）
   * - share_duration: int = <default>       💡 分享天数: n（填入指定天数），-1(长期)
   * - is_custom_code: 0 | 1 = <default>     💡 用户自定义口令（不用管）
   * - auto_fill_recvcode: 0 | 1 = <default> 💡 分享链接自动填充口令（不用管）
   * - auto_renewal: 0 | 1 = <default>       💡 是否自动续期
   * - share_channel: int = <default>        💡 分享渠道代码（不用管）
   * - action: str = <default>               💡 操作: "cancel":取消分享 "delete":删除分享
   * - skip_login_down_flow_limit: "" | int  = <default> 💡 设置免登录下载限制流量，如果为 "" 则不限，单位: 字节
   * - access_user_ids = int | str = <default> 💡 设置访问账号，多个用逗号 "," 隔开
   * - receive_user_limit: int = <default> 💡 接收次数
   * - reset_receive_user: 0 | 1 = <default> 💡 重置接收次数
   */
  async shareUpdate(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/share/updateshare`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 变更（自己的）分享的配置（例如改访问密码，取消分享）
   * POST https://proapi.115.com/android/2.0/share/updateshare
   * :payload:
   * - share_code: str
   * - receive_code: str = <default>         💡 接收码（访问密码）
   * - share_duration: int = <default>       💡 分享天数: n（填入指定天数），-1(长期)
   * - is_custom_code: 0 | 1 = <default>     💡 用户自定义口令（不用管）
   * - auto_fill_recvcode: 0 | 1 = <default> 💡 分享链接自动填充口令（不用管）
   * - share_channel: int = <default>        💡 分享渠道代码（不用管）
   * - action: str = <default>               💡 操作: "cancel":取消分享 "delete":删除分享
   * - skip_login_down_flow_limit: "" | int  = <default> 💡 设置免登录下载限制流量，如果为 "" 则不限，单位: 字节
   * - access_user_ids = int | str = <default> 💡 设置访问账号，多个用逗号 "," 隔开
   * - receive_user_limit: int = <default> 💡 接收次数
   * - reset_receive_user: 0 | 1 = <default> 💡 重置接收次数
   */
  async shareUpdateApp(this: P115ClientBase, payload: Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/share/updateshare`, base_url: baseUrl, app: app });
    return this.request(api, { method: "POST", data: payload });
  }
};
