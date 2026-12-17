import { completeUrl } from "../util.ts";
import type { ClientBase } from "../client-base.ts";

type P115ClientBase = ClientBase;

export const fs2Methods = {

  // ========== File System API part 2 ==========

  /**
   * 罗列标签列表（如果要获取做了标签的文件列表，用 `fs_search` 接口）
   * GET https://proapi.115.com/android/label/list
   * :payload:
   * - offset: int = 0 💡 索引偏移，从 0 开始
   * - limit: int = 11500 💡 最多返回数量
   * - keyword: str = <default> 💡 搜索关键词
   * - sort: "name" | "update_time" | "create_time" = <default> 💡 排序字段
   * - 名称: "name"
   * - 创建时间: "create_time"
   * - 更新时间: "update_time"
   * - order: "asc" | "desc" = <default> 💡 排序顺序："asc"(升序), "desc"(降序)
   */
  async fsLabelListApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/label/list`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { keyword: payload };
    if (typeof payload !== "object" || payload === null) payload = { keyword: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 为文件或目录设置标签，此接口是对 `fs_edit` 的封装
   * .. attention::
   * 这个接口会把标签列表进行替换，而不是追加
   * .. hint::
   * 为单个文件或目录，设置一个不存在的标签 id，比如 1，会清空标签，但可产生事件（批量设置时无事件，可能是 bug）
   * .. code:: python
   * client.fs_label_set(id, 1)
   */
  async fsLabelSet(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 为文件或目录设置标签，此接口是对 `fs_files_update_app` 的封装
   * .. attention::
   * 这个接口会把标签列表进行替换，而不是追加
   */
  async fsLabelSetApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 批量设置标签
   * POST https://webapi.115.com/files/batch_label
   * :payload:
   * - action: "add" | "remove" | "reset" | "replace" 💡 操作名
   * - "add": 添加
   * - "remove": 移除
   * - "reset": 重设
   * - "replace": 替换
   * - file_ids: int | str 💡 文件或目录 id，多个用逗号 "," 隔开
   * - file_label: int | str = <default> 💡 标签 id，多个用逗号 "," 隔开
   * - file_label[{file_label}]: int | str = <default> 💡 action 为 replace 时使用此参数，file_label[{原标签id}]: {目标标签id}，例如 file_label[123]: 456，就是把 id 是 123 的标签替换为 id 是 456 的标签
   */
  async fsLabelBatch(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/batch_label`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 批量设置标签
   * POST https://proapi.115.com/android/files/batch_label
   * :payload:
   * - action: "add" | "remove" | "reset" | "replace" 💡 操作名
   * - "add": 添加
   * - "remove": 移除
   * - "reset": 重设
   * - "replace": 替换
   * - file_ids: int | str 💡 文件或目录 id，多个用逗号 "," 隔开
   * - file_label: int | str = <default> 💡 标签 id，多个用逗号 "," 隔开
   * - file_label[{file_label}]: int | str = <default> 💡 action 为 replace 时使用此参数，file_label[{原标签id}]: {目标标签id}，例如 file_label[123]: 456，就是把 id 是 123 的标签替换为 id 是 456 的标签
   */
  async fsLabelBatchApp(this: P115ClientBase, payload: Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/android/files/batch_label`, base_url: baseUrl, app: app });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 新建目录（会尝试创建所有的中间节点）
   * POST http://proapi.115.com/app/chrome/add_path
   * .. note::
   * 1. 目录层级最多 25 级（不算文件节点的话）
   * 2. 名字不能包含 3 个字符之一 "<>，如果包含，则会被替换为 _
   * .. attention::
   * 这个方法并不产生 115 生活的操作事件
   * :payload:
   * - path: str
   * - parent_id: int | str = 0
   */
  async fsMakedirsApp(this: P115ClientBase, payload: string | Record<string, any>, app = "chrome", baseUrl = "https://proapi.115.com"): Promise<any> {
     let api: string;
    api = completeUrl({ path: `/app/chrome/add_path`, base_url: baseUrl });
     api = completeUrl({ path: `/2.0/ufile/add_path`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { path: payload };
    if (typeof payload !== "object" || payload === null) payload = { path: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 新建目录
   * POST https://webapi.115.com/files/add
   * .. note::
   * 1. 目录层级最多 25 级（不算文件节点的话）
   * 2. 名字不能包含 3 个字符之一 "<>，但是文件可以通过上传来突破此限制
   * :payload:
   * - cname: str
   * - pid: int | str = 0
   */
  async fsMkdir(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/add`, base_url: baseUrl });
    if (typeof payload === "string") payload = { cname: payload };
    if (typeof payload !== "object" || payload === null) payload = { cname: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 新建目录，此接口是对 `fs_folder_update_app` 的封装
   * :payload:
   * - name: str    💡 名字
   * - pid: int | str = 0 💡 上级目录的 id
   */
  async fsMkdirApp(this: P115ClientBase, payload: Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    if (typeof payload === "string") payload = { name: payload };
    if (typeof payload !== "object" || payload === null) payload = { name: payload };
  },
  /**
   * 移动文件或目录
   * POST https://webapi.115.com/files/move
   * .. caution::
   * ⚠️ 请不要并发执行，限制在 5 万个文件和目录以内
   * .. caution::
   * 你可以把文件或目录移动到其它目录 id 下，即使是不存在的 id
   * 因此，我定义了一个概念，悬空节点，此节点的 aid=1，但它有一个祖先节点，要么不存在，要么 aid != 1
   * 你可以用 ``P115Client.tool_space()`` 方法，使用【校验空间】功能，把所有悬空节点找出来，放到根目录下的【修复文件】目录，此接口一天只能用一次
   * :payload:
   * - fid: int | str 💡 文件或目录 id，只接受单个 id
   * - fid[]: int | str
   * - ...
   * - fid[0]: int | str
   * - fid[1]: int | str
   * - ...
   * - pid: int | str = 0 💡 目标目录 id
   * - move_proid: str = <default> 💡 任务 id
   */
  async fsMove(this: P115ClientBase, payload: number | string | Record<string, any> = 0, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/move`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { fid: payload };
    if (typeof payload !== "object" || payload === null) payload = { fid: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 移动文件或目录
   * POST https://proapi.115.com/android/files/move
   * .. caution::
   * ⚠️ 请不要并发执行，限制在 5 万个文件和目录以内
   * :payload:
   * - ids: int | str    💡 文件或目录 id，多个用逗号 "," 隔开
   * - to_cid: int | str 💡 目标目录 id
   * - user_id: int | str = <default> 💡 用户 id
   */
  async fsMoveApp(this: P115ClientBase, payload: number | string | Record<string, any> = 0, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/move`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { ids: payload };
    if (typeof payload !== "object" || payload === null) payload = { ids: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 移动任务的进度
   * GET https://webapi.115.com/files/move_progress
   * :payload:
   * - move_proid: str = <default> 💡 任务 id
   */
  async fsMoveProgress(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/move_progress`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { move_proid: payload };
    if (typeof payload !== "object" || payload === null) payload = { move_proid: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取音乐信息（其实只有一个下载链接）
   * GET https://webapi.115.com/files/music
   * :payload:
   * - pickcode: str 💡 提取码
   * - topic_id: int = <default>
   * - music_id: int = <default>
   * - download: int = <default>
   */
  async fsMusic(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/music`, base_url: baseUrl });
    if (typeof payload === "string") payload = { pickcode: payload };
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取音乐信息
   * GET https://proapi.115.com/android/music/musicplay
   * .. note::
   * 即使文件格式不正确或者过大（超过 200 MB），也可返回一些信息（包括 parent_id），但如果是目录则信息匮乏（但由此也可判定一个目录）
   * :payload:
   * - pickcode: str 💡 提取码
   * - music_id: int = <default>
   * - topic_id: int = <default>
   */
  async fsMusicApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/music/musicplay`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { pickcode: payload };
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 检查音乐文件是否存在
   * GET https://webapi.115.com/files/music_file_exist
   * :payload:
   * - pickcode: str 💡 提取码
   * - topic_id: int = <default>
   * - music_id: int = <default>
   * - download: int = <default>
   */
  async fsMusicFileExist(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/music_file_exist`, base_url: baseUrl });
    if (typeof payload === "string") payload = { pickcode: payload };
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 罗列星标听单
   * GET https://webapi.115.com/files/music_fond_list
   */
  async fsMusicFondList(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/music_fond_list`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 罗列星标听单
   * GET https://proapi.115.com/android/music/music_fond_list
   */
  async fsMusicFondListApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/music/music_fond_list`, base_url: baseUrl, app: app });
    return this.request(api);
  },
  /**
   * 给听单加减星标
   * POST https://webapi.115.com/files/music_topic_fond
   * :payload:
   * - topic_id: int
   * - fond: 0 | 1 = 1
   */
  async fsMusicFondSet(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/music_topic_fond`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { topic_id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 包含音乐的目录列表（专属文件）
   * GET https://webapi.115.com/files/include_music_list
   * :payload:
   * - asc: 0 | 1 = 0
   * - limit: int = 1150
   * - offset: int = 0
   * - order: str = "user_etime"
   */
  async fsMusicIncludeList(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/include_music_list`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 包含音乐的目录列表（专属文件）
   * GET https://proapi.115.com/android/music/include_music_list
   * :payload:
   * - asc: 0 | 1 = 0
   * - limit: int = 1150
   * - offset: int = 0
   * - order: str = "user_etime"
   */
  async fsMusicIncludeListApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/music/include_music_list`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取音乐封面等信息
   * GET https://webapi.115.com/files/music_info
   * :payload:
   * - pickcode: str 💡 提取码
   */
  async fsMusicInfo(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/music_info`, base_url: baseUrl });
    if (typeof payload === "string") payload = { pickcode: payload };
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取音乐封面等信息
   * GET https://proapi.115.com/android/music/musicdetail
   * :payload:
   * - pickcode: str 💡 提取码
   */
  async fsMusicInfoApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/music/musicdetail`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { pickcode: payload };
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 罗列听单中的文件
   * GET https://webapi.115.com/files/music_list
   * :payload:
   * - topic_id: int = 1 💡 听单 id。-1:星标 1:最近听过 2:最近接收 678469:临时听单(?)
   * - start: int = 0
   * - limit: int = 1150
   */
  async fsMusicList(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/music_list`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { topic_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 罗列听单中的文件
   * GET https://proapi.115.com/android/music/music_list
   * :payload:
   * - topic_id: int = 1 💡 听单 id。-1:星标 1:最近听过 2:最近接收 678469:临时听单(?)
   * - start: int = 0
   * - limit: int = 1150
   */
  async fsMusicListApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/music/music_list`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { topic_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 罗列听单或听单中的文件
   * GET https://webapi.115.com/files/musicnew
   * :payload:
   * - topic_id: int = 1 💡 听单 id。-1:星标 1:最近听过 2:最近接收 678469:临时听单(?)
   * - type: 0 | 1 = 0   💡 类型：0:文件 1:目录
   * - start: int = 0
   * - limit: int = 1150
   */
  async fsMusicNew(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/musicnew`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { topic_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 罗列听单或听单中的文件
   * GET https://proapi.115.com/android/music/musicnew
   * :payload:
   * - topic_id: int = 1 💡 听单 id。-1:星标 1:最近听过 2:最近接收 678469:临时听单(?)
   * - type: 0 | 1 = 0   💡 类型：0:文件 1:目录
   */
  async fsMusicNewApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/music/musicnew`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { topic_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 从听单添加或移除音乐，或者给音乐加减星标
   * POST https://webapi.115.com/files/music
   * :payload:
   * - file_id: int      💡 文件 id，多个用逗号 "," 隔开（op 为 "add" 和 "delete" 时需要）
   * - music_id: int = 1 💡 音乐 id（op 为 "fond" 时需要）
   * - topic_id: int = 1 💡 听单 id
   * - op: str = "add"   💡 操作类型："add": 添加到听单, "delete": 从听单删除, "fond": 设置星标
   * - fond: 0 | 1 = 1   💡 是否星标（op 为 "fond" 时需要），这个星标和 music_id 有关，和 file_id 无关
   */
  async fsMusicSet(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/music`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 音乐状态
   * GET https://webapi.115.com/files/music_status
   * :payload:
   * - pickcode: str 💡 提取码
   */
  async fsMusicStatus(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/music_status`, base_url: baseUrl });
    if (typeof payload === "string") payload = { pickcode: payload };
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 罗列听单
   * GET https://webapi.115.com/files/music_topic_listnew
   * .. caution::
   * 似乎查询参数并没有效果
   * :payload:
   * - fond: 0 | 1 = 0   💡 是否星标
   * - start: int = 0    💡 开始索引
   * - limit: int = 1150 💡 最多返回数量
   * - hidden: 0 | 1 = 0
   */
  async fsMusicTopicListnew(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/music_topic_listnew`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { start: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 罗列听单
   * GET https://proapi.115.com/android/music/musiclistnew
   * .. caution::
   * 似乎查询参数并没有效果
   * :payload:
   * - fond: 0 | 1 = 0   💡 是否星标
   * - start: int = 0    💡 开始索引
   * - limit: int = 1150 💡 最多返回数量
   */
  async fsMusicTopicListnewApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/music/musiclistnew`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { start: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 修改听单
   * POST https://webapi.115.com/files/music_topic
   * :payload:
   * - op: "edit" | "delete" | "add" 💡 操作类型："edit":改名 "delete":删除 "add":添加
   * - topic_id: int = <default> 💡 听单 id（op 不为 "add" 时需要）
   * - topic_name: str = <default> 💡 听单名字（op 为 "add" 和 "edit" 时需要）
   */
  async fsMusicTopicSet(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/music_topic`, base_url: baseUrl });
    if (typeof payload === "string") payload = { id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 设置某个目录内文件的默认排序
   * POST https://webapi.115.com/files/order
   * :payload:
   * - user_order: str 💡 用某字段排序
   * - "file_name": 文件名
   * - "file_size": 文件大小
   * - "file_type": 文件种类
   * - "user_utime": 修改时间
   * - "user_ptime": 创建时间
   * - "user_otime": 上一次打开时间
   * - file_id: int | str = 0 💡 目录 id，对应 parent_id
   * - user_asc: 0 | 1 = <default> 💡 是否升序排列
   * - fc_mix: 0 | 1 = <default> 💡 是否目录和文件混合，如果为 0 则目录在前（目录置顶）
   * - module: str = <default> 💡 "label_search" 表示用于搜索的排序
   */
  async fsOrderSet(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/order`, base_url: baseUrl });
    if (typeof payload === "string") payload = { user_order: payload };
    if (typeof payload !== "object" || payload === null) payload = { user_order: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 设置某个目录内文件的默认排序
   * POST https://proapi.115.com/android/2.0/ufile/order
   * .. error::
   * 这个接口暂时并不能正常工作，应该是参数构造有问题，暂时请用 ``P115Client.fs_order_set()``
   * :payload:
   * - user_order: str 💡 用某字段排序
   * - "file_name": 文件名
   * - "file_size": 文件大小
   * - "file_type": 文件种类
   * - "user_utime": 修改时间
   * - "user_ptime": 创建时间
   * - "user_otime": 上一次打开时间
   * - file_id: int | str = 0 💡 目录 id，对应 parent_id
   * - user_asc: 0 | 1 = <default> 💡 是否升序排列
   * - fc_mix: 0 | 1 = <default> 💡 是否目录和文件混合，如果为 0 则目录在前（目录置顶）
   * - module: str = <default> 💡 "label_search" 表示用于搜索的排序
   */
  async fsOrderSetApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/ufile/order`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { user_order: payload };
    if (typeof payload !== "object" || payload === null) payload = { user_order: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 文档预览
   * POST  https://webapi.115.com/files/preview
   * :payload:
   * - pickcode: str 💡 提取码
   */
  async fsPreview(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/preview`, base_url: baseUrl });
    if (typeof payload === "string") payload = { pickcode: payload };
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 重命名文件或目录
   * POST https://webapi.115.com/files/batch_rename
   * :payload:
   * - files_new_name[{file_id}]: str 💡 值为新的文件名（basename）
   */
  async fsRename(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/batch_rename`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 重命名文件或目录
   * POST https://proapi.115.com/android/files/batch_rename
   * :payload:
   * - files_new_name[{file_id}]: str 💡 值为新的文件名（basename）
   */
  async fsRenameApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/batch_rename`, base_url: baseUrl, app: app });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 提交模拟批量重命名请求（提示：较为复杂，自己抓包研究）
   * POST https://aps.115.com/rename/set_names.php
   */
  async fsRenameSetNames(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://aps.115.com"): Promise<any> {
    const api = completeUrl({ path: `/rename/set_names.php`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取批量重命名的模拟结果（提示：较为复杂，自己抓包研究）
   * POST https://aps.115.com/rename/reset_names.php
   */
  async fsRenameResetNames(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://aps.115.com"): Promise<any> {
    const api = completeUrl({ path: `/rename/reset_names.php`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 查找重复文件（罗列除此以外的 sha1 相同的文件）
   * GET https://webapi.115.com/files/get_repeat_sha
   * :payload:
   * - file_id: int | str
   * - offset: int = 0
   * - limit: int = 1150
   * - source: str = ""
   */
  async fsRepeatSha1(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/get_repeat_sha`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 查找重复文件（罗列除此以外的 sha1 相同的文件）
   * GET https://proapi.115.com/android/2.0/ufile/get_repeat_sha
   * :payload:
   * - file_id: int | str
   * - offset: int = 0
   * - limit: int = 1150
   * - source: str = ""
   */
  async fsRepeatSha1App(this: P115ClientBase, payload: number | string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/ufile/get_repeat_sha`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 给文件或目录评分
   * POST https://webapi.115.com/files/score
   * :payload:
   * - file_id: int | str 💡 文件或目录 id，多个用逗号 "," 隔开
   * - score: int = 0     💡 0 为删除评分
   */
  async fsScoreSet(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/score`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 搜索文件或目录
   * GET https://webapi.115.com/files/search
   * .. attention::
   * 最多只能取回前 10,000 条数据，也就是 `limit + offset <= 10_000`，不过可以一次性取完
   * 不过就算正确设置了 `limit` 和 `offset`，并且总数据量大于 `limit + offset`，可能也不足 `limit`，这应该是 bug，也就是说，就算数据总量足够你也取不到足量
   * 它返回数据中的 `count` 字段的值表示总数据量（即使你只能取前 10,000 条），往往并不准确，最多能当作一个可参考的估计值
   * 这个接口实际上不支持在查询中直接设置排序，只能由 ``P115Client.fs_order_set()`` 设置
   * .. note::
   * 搜索接口甚至可以把上级 id 关联错误的文件或目录都搜索出来。一般是因为把文件或目录移动到了一个不存在的 id 下，你可以用某些关键词把他们搜索出来，然后移动到一个存在的目录中，就可以恢复他们了，或者使用 ``P115Client.tool_space()`` 接口来批量恢复
   * .. important::
   * 一般使用的话，要提供 "search_value" 或 "file_label"，不然返回数据里面看不到任何一条数据，即使你指定了其它参数
   * 下面指定的很多参数其实是一点效果都没有的，具体可以实际验证
   * :payload:
   * - aid: int = 1 💡 area_id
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
   * - asc: 0 | 1 = <default> 💡 是否升序排列
   * - cid: int | str = 0 💡 目录 id，对应 parent_id
   * - count_folders: 0 | 1 = <default> 💡 是否统计目录数，这样就会增加 "folder_count" 和 "file_count" 字段作为统计
   * - date: str = <default> 💡 筛选日期，格式为 YYYY-MM-DD（或者 YYYY-MM 或 YYYY），具体可以看文件信息中的 "t" 字段的值
   * - fc: 0 | 1 = <default> 💡 只显示文件或目录。1:只显示目录 2:只显示文件
   * - fc_mix: 0 | 1 = <default> 💡 是否目录和文件混合，如果为 0 则目录在前（目录置顶）
   * - file_label: int | str = <default> 💡 标签 id
   * - gte_day: str 💡 搜索结果匹配的开始时间；格式：YYYY-MM-DD
   * - limit: int = 32 💡 一页大小，意思就是 page_size
   * - lte_day: str 💡 搜索结果匹配的结束时间；格式：YYYY-MM-DD
   * - o: str = <default> 💡 用某字段排序
   * - "file_name": 文件名
   * - "file_size": 文件大小
   * - "file_type": 文件种类
   * - "user_utime": 修改时间
   * - "user_ptime": 创建时间
   * - "user_otime": 上一次打开时间
   * - offset: int = 0  💡 索引偏移，索引从 0 开始计算
   * - search_value: str = "." 💡 搜索文本，可以是 sha1
   * - source: str = <default> 💡 来源
   * - star: 0 | 1 = <default> 💡 是否打星标
   * - suffix: str = <default> 💡 文件后缀（扩展名），优先级高于 `type`
   * - type: int = <default>   💡 文件类型
   * - 0: 全部（仅当前目录）
   * - 1: 文档
   * - 2: 图片
   * - 3: 音频
   * - 4: 视频
   * - 5: 压缩包
   * - 6: 软件/应用
   * - 7: 书籍
   * - 99: 所有文件
   */
  async fsSearch(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/search`, base_url: baseUrl });
    if (typeof payload === "string") payload = { search_value: payload };
    if (typeof payload !== "object" || payload === null) payload = { search_value: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 搜索文件或目录
   * GET https://proapi.115.com/android/2.0/ufile/search
   * .. attention::
   * 最多只能取回前 10,000 条数据，也就是 `limit + offset <= 10_000`，不过可以一次性取完
   * 不过就算正确设置了 `limit` 和 `offset`，并且总数据量大于 `limit + offset`，可能也不足 `limit`，这应该是 bug，也就是说，就算数据总量足够你也取不到足量
   * 它返回数据中的 `count` 字段的值表示总数据量（即使你只能取前 10,000 条），往往并不准确，最多能当作一个可参考的估计值
   * :payload:
   * - aid: int = 1 💡 area_id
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
   * - asc: 0 | 1 = <default> 💡 是否升序排列
   * - cid: int | str = 0 💡 目录 id。cid=-1 时，表示不返回列表任何内容
   * - count_folders: 0 | 1 = <default>
   * - date: str = <default> 💡 筛选日期
   * - fc: 0 | 1 = <default> 💡 只显示文件或目录。1:只显示目录 2:只显示文件
   * - fc_mix: 0 | 1 = <default> 💡 是否目录和文件混合，如果为 0 则目录在前（目录置顶）
   * - file_label: int | str = <default> 💡 标签 id
   * - gte_day: str 💡 搜索结果匹配的开始时间；格式：YYYY-MM-DD
   * - limit: int = 32 💡 一页大小，意思就是 page_size
   * - lte_day: str 💡 搜索结果匹配的结束时间；格式：YYYY-MM-DD
   * - o: str = <default> 💡 用某字段排序
   * - "file_name": 文件名
   * - "file_size": 文件大小
   * - "file_type": 文件种类
   * - "user_utime": 修改时间
   * - "user_ptime": 创建时间
   * - "user_otime": 上一次打开时间
   * - offset: int = 0  💡 索引偏移，索引从 0 开始计算
   * - search_value: str = "." 💡 搜索文本，可以是 sha1
   * - source: str = <default>
   * - star: 0 | 1 = <default> 💡 是否星标文件
   * - suffix: str = <default> 💡 后缀名（优先级高于 `type`）
   * - type: int = <default> 💡 文件类型
   * - 0: 全部（仅当前目录）
   * - 1: 文档
   * - 2: 图片
   * - 3: 音频
   * - 4: 视频
   * - 5: 压缩包
   * - 6: 软件/应用
   * - 7: 书籍
   * - 99: 所有文件
   * - version: str = <default> 💡 版本号，比如 3.1
   */
  async fsSearchApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/ufile/search`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { search_value: payload };
    if (typeof payload !== "object" || payload === null) payload = { search_value: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 搜索文件或目录
   * GET https://proapi.115.com/android/files/search
   * .. attention::
   * 最多只能取回前 10,000 条数据，也就是 `limit + offset <= 10_000`，不过可以一次性取完
   * 不过就算正确设置了 `limit` 和 `offset`，并且总数据量大于 `limit + offset`，可能也不足 `limit`，这应该是 bug，也就是说，就算数据总量足够你也取不到足量
   * 它返回数据中的 `count` 字段的值表示总数据量（即使你只能取前 10,000 条），往往并不准确，最多能当作一个可参考的估计值
   * :payload:
   * - aid: int = 1 💡 area_id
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
   * - asc: 0 | 1 = <default> 💡 是否升序排列
   * - cid: int | str = 0 💡 目录 id。cid=-1 时，表示不返回列表任何内容
   * - count_folders: 0 | 1 = <default>
   * - date: str = <default> 💡 筛选日期
   * - fc: 0 | 1 = <default> 💡 只显示文件或目录。1:只显示目录 2:只显示文件
   * - fc_mix: 0 | 1 = <default> 💡 是否目录和文件混合，如果为 0 则目录在前（目录置顶）
   * - file_label: int | str = <default> 💡 标签 id
   * - gte_day: str 💡 搜索结果匹配的开始时间；格式：YYYY-MM-DD
   * - limit: int = 32 💡 一页大小，意思就是 page_size
   * - lte_day: str 💡 搜索结果匹配的结束时间；格式：YYYY-MM-DD
   * - o: str = <default> 💡 用某字段排序
   * - "file_name": 文件名
   * - "file_size": 文件大小
   * - "file_type": 文件种类
   * - "user_utime": 修改时间
   * - "user_ptime": 创建时间
   * - "user_otime": 上一次打开时间
   * - offset: int = 0  💡 索引偏移，索引从 0 开始计算
   * - search_value: str = "." 💡 搜索文本，可以是 sha1
   * - source: str = <default>
   * - star: 0 | 1 = <default> 💡 是否星标文件
   * - suffix: str = <default> 💡 后缀名（优先级高于 `type`）
   * - type: int = <default> 💡 文件类型
   * - 0: 全部（仅当前目录）
   * - 1: 文档
   * - 2: 图片
   * - 3: 音频
   * - 4: 视频
   * - 5: 压缩包
   * - 6: 软件/应用
   * - 7: 书籍
   * - 99: 所有文件
   * - version: str = <default> 💡 版本号，比如 3.1
   */
  async fsSearchApp2(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/search`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { search_value: payload };
    if (typeof payload !== "object" || payload === null) payload = { search_value: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 通过 sha1 搜索文件
   * GET https://webapi.115.com/files/shasearch
   * .. note::
   * 这是个非常早期的接口，高级功能请直接使用 `client.fs_search`。这个方法最多只能获得一条记录，并且不支持指定搜索目录，而且当未搜索到时，返回的信息为 '{"state": false, "error": "文件错误"}'
   * :payload:
   * - sha1: str
   */
  async fsShasearch(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/shasearch`, base_url: baseUrl });
    if (typeof payload === "string") payload = { sha1: payload };
    if (typeof payload !== "object" || payload === null) payload = { sha1: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 为目录设置显示时长，此接口是对 `fs_edit` 的封装
   */
  async fsShowPlayLongSet(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 为目录设置显示时长，此接口是对 `fs_files_update_app` 的封装
   */
  async fsShowPlayLongSetApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 获取数据报告（截至月末数据，分组聚合）
   * GET https://webapi.115.com/user/report
   * :payload:
   * - month: str 💡 年月，格式为 YYYYMM
   */
  async fsSpaceReport(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/user/report`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { month: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取数据报告（当前数据，分组聚合）
   * POST https://webapi.115.com/user/space_summury
   */
  async fsSpaceSummury(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/user/space_summury`, base_url: baseUrl });
    return this.request(api, { method: "POST" });
  },
  /**
   * 为文件或目录设置或取消星标
   * POST https://webapi.115.com/files/star
   * .. note::
   * 如果其中任何一个 id 目前已经被删除，则会直接返回错误信息
   * :payload:
   * - file_id: int | str 💡 文件或目录 id，多个用逗号 "," 隔开
   * - star: 0 | 1 = 1
   */
  async fsStarSet(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/star`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 为文件或目录设置或取消星标
   * POST https://proapi.115.com/android/files/star
   * .. note::
   * 如果其中任何一个 id 目前已经被删除，则会直接返回错误信息
   * :payload:
   * - ids: int | str 💡 文件或目录 id，多个用逗号 "," 隔开
   * - star: 0 | 1 = 1
   * - user_id: int | str = <default> 💡 用户 id
   */
  async fsStarSetApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/star`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取使用空间的统计数据（最简略，如需更详细，请用 `fs.user_space_info()`）
   * GET https://115.com/index.php?ct=ajax&ac=get_storage_info
   */
  async fsStorageInfo(this: P115ClientBase, baseUrl = "https://115.com"): Promise<any> {
    const api = completeUrl({ path: `/index.php`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 通过 pickcode 获取文件信息
   * POST https://webapi.115.com/files/supervision
   * :payload:
   * - pickcode: str
   * - preview_type: str = "file" 💡 file:文件 doc:文档 video:视频 music:音乐 pic:图片
   * - module: int = 10
   */
  async fsSupervision(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/supervision`, base_url: baseUrl });
    if (typeof payload === "string") payload = { pickcode: payload };
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 通过 pickcode 获取文件信息
   * POST https://proapi.115.com/android/files/supervision
   * :payload:
   * - pickcode: str
   * - preview_type: str = "file" 💡 file:文件 doc:文档 video:视频 music:音乐 pic:图片
   * - module: int = 10
   */
  async fsSupervisionApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/supervision`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { pickcode: payload };
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取系统目录（在根目录下，使用 `fs_files` 接口罗列时，数目体现在返回值的 `sys_count` 字段）
   * GET https://proapi.115.com/android/files/getpackage
   * :payload:
   * - sys_dir: int 💡 0:最近接收 1:手机相册 2:云下载 3:我的时光记录 4,10,20,21,22,30,40,50,60,70:(未知)
   */
  async fsSysDir(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/getpackage`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { sys_dir: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 文件或目录置顶
   * POST https://webapi.115.com/files/top
   * :payload:
   * - file_id: int | str 💡 文件或目录的 id，多个用逗号 "," 隔开
   * - top: 0 | 1 = 1
   */
  async fsTopSet(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/top`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取视频信息和 m3u8 链接列表
   * GET https://webapi.115.com/files/video
   * .. caution::
   * `local` 在有些视频上不起作用，无论如何，都相当于 `local=0`，可能是因为文件超过 200 MB
   * 但如果 `local=1` 有效，则返回仅可得到下载链接，key 为 "download_url"
   * .. important::
   * 仅这几种设备可用：`harmony`, `web`, `desktop`, **wechatmini**, **alipaymini**, **tv**
   * 但是如果要获取 m3u8 文件，则要提供 web 设备的 cookies，否则返回空数据
   * .. note::
   * 如果返回信息中有 "queue_url"，则可用于查询转码状态
   * 如果视频从未被转码过，则会自动推送转码
   * :payload:
   * - pickcode: str 💡 提取码
   * - share_id: int | str = <default> 💡 分享 id
   * - local: 0 | 1 = <default> 💡 是否本地，如果为 1，则不包括 m3u8
   */
  async fsVideo(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/video`, base_url: baseUrl });
    if (typeof payload === "string") payload = { pickcode: payload };
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取视频信息和 m3u8 链接列表
   * POST https://proapi.115.com/android/2.0/video/play
   * .. important::
   * 仅这几种设备可用：`115android`, `115ios`, `115ipad`, `android`, `ios`, `qandroid`, `qios`, **wechatmini**, **alipaymini**, **tv**
   * :payload:
   * - pickcode: str 💡 提取码
   * - share_id: int | str = <default> 💡 分享 id
   * - local: 0 | 1 = <default> 💡 是否本地，如果为 1，则不包括 m3u8
   * - user_id: int | str = <default> 💡 用户 id
   */
  async fsVideoApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/video/play`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { id: payload };
  },
  /**
   * 切换视频清晰度
   * .. caution::
   * 暂时没搞清楚调用了以后，到底有什么效果，所以建议不要用，除非你知道
   * GET https://webapi.115.com/files/video_def
   * :payload:
   * - definition: str
   */
  async fsVideoDefSet(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/video_def`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { definition: payload };
    if (typeof payload !== "object" || payload === null) payload = { definition: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取视频的 m3u8 文件列表，此接口必须使用 web 的 cookies
   * GET https://115.com/api/video/m3u8/{pickcode}.m3u8?definition={definition}
   * .. attention::
   * 这个接口只支持 web 的 cookies，其它设备会返回空数据，而且获取得到的 m3u8 里的链接，也是 m3u8，会绑定前一次请求时的 user-agent
   * :param pickcode: 视频文件的 pickcode
   * :param definition: 画质，默认列出所有画质。但可进行筛选，常用的为：
   * - 0: 各种分辨率（默认）
   * - 1: SD 标清（约为 480p）
   * - 3: HD 超清（约为 720p）
   * - 4: UD 1080P（约为 1080p）
   * - 5: BD 4K
   * - 100: 原画（尺寸和原始的相同）
   * :param async_: 是否异步
   * :param request_kwargs: 其余请求参数
   * :return: 接口返回值
   */
  async fsVideoM3u8(this: P115ClientBase, baseUrl = "https://115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/video/m3u8/${pickcode}.m3u8`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 获取视频字幕
   * GET https://webapi.115.com/movies/subtitle
   * :payload:
   * - pickcode: str
   */
  async fsVideoSubtitle(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/movies/subtitle`, base_url: baseUrl });
    if (typeof payload === "string") payload = { pickcode: payload };
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取视频字幕
   * GET https://proapi.115.com/android/2.0/video/subtitle
   * :payload:
   * - pickcode: str
   */
  async fsVideoSubtitleApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/video/subtitle`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { pickcode: payload };
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取视频的转码进度
   * GET https://transcode.115.com/api/1.0/android/1.0/trans_code/check_transcode_job
   * :payload:
   * - sha1: str
   * - priority: int = 100 💡 优先级
   */
  async fsVideoTranscode(this: P115ClientBase, payload: Record<string, any>, app = "web", baseUrl = "https://transcode.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/trans_code/check_transcode_job`, base_url: baseUrl });
    if (typeof payload === "string") payload = { sha1: payload };
    if (typeof payload !== "object" || payload === null) payload = { sha1: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 批量删除操作历史：批量删除 115 生活事件列表
   * POST https://life.115.com/api/1.0/web/1.0/life/life_batch_delete
   * :payload:
   * - delete_data: str 💡 JSON array，每条数据格式为 {"relation_id": str, "behavior_type": str}
   */
  async lifeBatchDelete(this: P115ClientBase, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/life/life_batch_delete`, base_url: baseUrl });
  },
  /**
   * 获取 life_list 操作记录明细
   * GET https://webapi.115.com/behavior/detail
   * .. attention::
   * 这个接口最多能拉取前 10_000 条数据，且响应速度也较差，请优先使用 ``P115Client.life_behavior_detail_app()``
   * .. caution::
   * 缺乏下面这些事件：
   * - 复制文件
   * - 文件改名
   * - 从回收站还原文件或目录
   * :payload:
   * - type: str = "" 💡 操作类型，若不指定则是全部
   * - "upload_image_file": 1 💡 上传图片
   * - "upload_file":       2 💡 上传文件或目录（不包括图片）
   * - "star_image":        3 💡 给图片设置星标
   * - "star_file":         4 💡 给文件或目录设置星标（不包括图片）
   * - "move_image_file":   5 💡 移动图片
   * - "move_file":         6 💡 移动文件或目录（不包括图片）
   * - "browse_image":      7 💡 浏览图片
   * - "browse_video":      8 💡 浏览视频
   * - "browse_audio":      9 💡 浏览音频
   * - "browse_document":  10 💡 浏览文档
   * - "receive_files":    14 💡 接收文件
   * - "new_folder":       17 💡 新增目录
   * - "copy_folder":      18 💡 复制目录
   * - "folder_label":     19 💡 目录设置标签
   * - "folder_rename":    20 💡 目录改名
   * - "delete_file":      22 💡 删除文件或目录
   * - "copy_file":         ? 💡 复制文件（未实现）
   * - "rename_file":       ? 💡 文件改名（未实现）
   * - limit: int = 32          💡 最大值为 1_000
   * - offset: int = 0
   * - date: str = <default>    💡 日期，格式为 'YYYY-MM-DD'，若指定则只拉取这一天的数据
   */
  async lifeBehaviorDetail(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/behavior/detail`, base_url: baseUrl });
    if (typeof payload === "string") payload = { type: payload };
    if (typeof payload !== "object" || payload === null) payload = { type: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取 life_list 操作记录明细
   * GET https://proapi.115.com/android/behavior/detail
   * .. caution::
   * 缺乏下面这些事件：
   * - 复制文件
   * - 文件改名
   * - 从回收站还原文件或目录
   * :payload:
   * - type: str = "" 💡 操作类型
   * - "upload_image_file": 1 💡 上传图片
   * - "upload_file":       2 💡 上传文件或目录（不包括图片）
   * - "star_image":        3 💡 给图片设置星标
   * - "star_file":         4 💡 给文件或目录设置星标（不包括图片）
   * - "move_image_file":   5 💡 移动图片
   * - "move_file":         6 💡 移动文件或目录（不包括图片）
   * - "browse_image":      7 💡 浏览图片
   * - "browse_video":      8 💡 浏览视频
   * - "browse_audio":      9 💡 浏览音频
   * - "browse_document":  10 💡 浏览文档
   * - "receive_files":    14 💡 接收文件
   * - "new_folder":       17 💡 新增目录
   * - "copy_folder":      18 💡 复制目录
   * - "folder_label":     19 💡 目录设置标签
   * - "folder_rename":    20 💡 目录改名
   * - "delete_file":      22 💡 删除文件或目录
   * - "copy_file":         ? 💡 复制文件（未实现）
   * - "rename_file":       ? 💡 文件改名（未实现）
   * - limit: int = 32          💡 最大值为 1_000
   * - offset: int = 0
   * - date: str = <default>    💡 日期，格式为 YYYY-MM-DD，若指定则只拉取这一天的数据
   */
  async lifeBehaviorDetailApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/behavior/detail`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { type: payload };
    if (typeof payload !== "object" || payload === null) payload = { type: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 推送事件：浏览文档 "browse_document"
   * POST https://proapi.115.com/android/files/doc_behavior
   * :payload:
   * - file_id: int | str
   * - file_id[0]: int | str
   * - file_id[1]: int | str
   * - ...
   */
  async lifeBehaviorDocPostApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/doc_behavior`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 推送事件：浏览图片 "browse_image"
   * POST https://proapi.115.com/android/files/img_behavior
   * :payload:
   * - file_id: int | str
   * - file_id[0]: int | str
   * - file_id[1]: int | str
   * - ...
   */
  async lifeBehaviorImgPostApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/img_behavior`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取 115 生活的开关设置
   * GET https://life.115.com/api/1.0/web/1.0/calendar/getoption
   * .. hint::
   * app 可以是任意字符串，服务器并不做检查。其他可用 app="web" 的接口可能皆是如此
   */
  async lifeCalendarGetoption(this: P115ClientBase, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/calendar/getoption`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 获取 115 生活的开关设置
   * GET https://life.115.com/api/1.0/web/1.0/calendar/recent_operations_getoption
   */
  async lifeCalendarGetoption2(this: P115ClientBase, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/calendar/recent_operations_getoption`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 设置 115 生活的开关选项
   * POST https://life.115.com/api/1.0/web/1.0/calendar/setoption
   * :payload:
   * - locus: 0 | 1 = 1     💡 开启或关闭最近记录
   * - open_life: 0 | 1 = 1 💡 显示或关闭
   * - birthday: 0 | 1 = <default>
   * - holiday: 0 | 1 = <default>
   * - lunar: 0 | 1 = <default>
   * - view: 0 | 1 = <default>
   * - diary: 0 | 1 = <default>
   * - del_notice_item: 0 | 1 = <default>
   * - first_week: 0 | 1 = <default>
   */
  async lifeCalendarSetoption(this: P115ClientBase, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/calendar/setoption`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 设置 115 生活的开关选项
   * POST https://life.115.com/api/1.0/web/1.0/calendar/recent_operations_setoption
   * :payload:
   * - locus: 0 | 1 = 1     💡 开启或关闭最近记录
   * - open_life: 0 | 1 = 1 💡 显示或关闭
   * - birthday: 0 | 1 = <default>
   * - holiday: 0 | 1 = <default>
   * - lunar: 0 | 1 = <default>
   * - view: 0 | 1 = <default>
   * - diary: 0 | 1 = <default>
   * - del_notice_item: 0 | 1 = <default>
   * - first_week: 0 | 1 = <default>
   */
  async lifeCalendarSetoption2(this: P115ClientBase, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/calendar/recent_operations_setoption`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取节假日等
   * GET https://life.115.com/api/1.0/web/1.0/life/cdlist
   * :payload:
   * - start_time: int = <default>    💡 开始时间戳，单位是秒，默认为当年第一天零点
   * - end_time: int = <default>      💡 开始时间戳，单位是秒，默认为次年第一天零点前一秒
   * - holiday: 0 | 1 = <default>     💡 是否显示节假日
   * - only_public: 0 | 1 = <default>
   */
  async lifeCdlist(this: P115ClientBase, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/life/cdlist`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { end_time: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 批量获取图片的预览图链接
   * POST https://life.115.com/api/1.0/web/1.0/imgload/get_pic_url
   * .. hint::
   * 这个接口获取的链接似乎长久有效，而且支持任何文件（只要有人上传过），但限制文件大小在 50 MB 以内
   * .. tip::
   * 在获得的链接最后加上一个 ``&i=1``，就可以获取原始尺寸（但不一定是原图）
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
  async lifeGetPicUrl(this: P115ClientBase, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/imgload/get_pic_url`, base_url: baseUrl });
    if (typeof payload === "string") payload = { rs: payload };
    if (typeof payload !== "object" || payload === null) payload = { rs: payload };
  },
  /**
   * 清空操作历史：清空 115 生活事件列表
   * POST https://life.115.com/api/1.0/web/1.0/life/life_clear_history
   * :payload:
   * - tab_type: 0 | 1 = <default>
   */
  async lifeClearHistory(this: P115ClientBase, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/life/life_clear_history`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取备忘（记录/笔记/记事）、日记或日程的列表
   * GET https://life.115.com/api/1.0/web/1.0/life/glist
   * .. note::
   * 返回数据列表中，每一条都有个 `"type"` 字段，这个和请求参数里面的 `"type"` 含义并不同
   * - 2: 备忘
   * - 3: 日程
   * - 4: 瞬间
   * - 5: 日记
   * :payload:
   * - start: int = 0 💡 开始索引，从 0 开始
   * - limit: int = <default> 💡 分页大小
   * - type: int = 8 💡 分类：1,6:瞬间 2:日记+日程 3:备忘 4,7:瞬间+备忘 5:日记 8:所有（日记+备忘+日程）
   * - only_public: 0 | 1 = <default>
   * - msg_note: 0 | 1 = <default>
   * - option: 0 | 1 = <default>
   */
  async lifeGlist(this: P115ClientBase, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/life/glist`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { start: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取有数据的那几天零点的时间戳
   * GET https://life.115.com/api/1.0/web/1.0/life/life_has_data
   * :payload:
   * - end_time: int = <default>
   * - show_note_cal: 0 | 1 = <default>
   * - start_time: int = <default>
   */
  async lifeHasData(this: P115ClientBase, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/life/life_has_data`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { start_time: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 罗列登录和增删改操作记录（最新几条）
   * GET https://life.115.com/api/1.0/web/1.0/life/life_list
   * .. note::
   * 为了实现分页拉取，需要指定 last_data 参数。只要上次返回的数据不为空，就会有这个值，直接使用即可
   * .. hint::
   * 引用：https://cdnres.115.com/life/m_r/web/static_v11.0/homepage/lifetime.js
   * - 'upload_file'          => '上传文件'   💡 上传文件(非图片) 文件类
   * - 'upload_image_file'    => '上传图片'   💡 上传文件(图片)   文件类
   * - 'backup_album'         => '备份相册'   💡 备份相册         文件类
   * - 'sync_communication'   => '同步通讯录' 💡 同步通讯录       文件类
   * - 'receive_files'        => '接收文件'   💡 接收文件         文件类
   * - 'star_file'            => '星标文件'   💡 星标文件         文件类
   * - 'radar_sharing'        => '雷达分享'   💡 雷达分享         文件类
   * - 'file_search'          => '文件搜索'   💡 文件搜索         文件类
   * - 'move_file'            => '移动文件'   💡 移动文件(非图片) 文件类
   * - 'move_image_file'      => '移动图片'   💡 移动文件(图片)   文件类
   * - 'browse_document'      => '浏览文档'   💡 浏览文档         信息预览类
   * - 'browse_video'         => '浏览视频'   💡 浏览视频         信息预览类
   * - 'browse_audio'         => '浏览音频'   💡 浏览音频         信息预览类
   * - 'browse_image'         => '浏览图片'   💡 浏览图片         信息预览类
   * - 'publish_record'       => '发布记录'   💡 发布记录         信息发布类
   * - 'publish_calendar'     => '发布日程'   💡 发布日程         信息发布类
   * - 'publish_home'         => '发布传说'   💡 发布传说         信息发布类
   * - 'account_security'     => '账号安全'   💡 账号安全         账号安全类
   * 一些筛选条件::
   * - 全部：type=0
   * - 上传文件：type=1&file_behavior_type=1
   * - 浏览文件：type=1&file_behavior_type=2
   * - 星标文件：type=1&file_behavior_type=3
   * - 移动文件：type=1&file_behavior_type=4
   * - 目录：type=1&file_behavior_type=5
   * - 备份：type=1&file_behavior_type=6
   * - 删除文件：type=1&file_behavior_type=7
   * - 账号安全：type=2
   * - 通讯录：type=3
   * - 其他：type=99
   * 一些类型分类::
   * .. code:: python
   * {
   * 'file':['upload_file', 'upload_image_file', 'backup_album', 'sync_communication',
   * 'receive_files', 'star_file', 'radar_sharing', 'file_search', 'move_file',
   * 'move_image_file', 'star_image', 'del_photo_image', 'del_similar_image',
   * 'generate_smart_albums', 'new_person_albums', 'del_person_albums',
   * 'generate_photo_story', 'share_photo', 'folder_rename', 'folder_label',
   * 'new_folder', 'copy_folder', 'delete_file'],
   * 'review':['browse_video', 'browse_document', 'browse_audio', 'browse_image'],
   * 'edit':['publish_record', 'publish_calendar', 'publish_home'],
   * 'safe':['account_security'],
   * 'cloud':[],
   * 'share': ['share_contact']
   * }
   * :payload:
   * - start: int = 0
   * - limit: int = 1_000
   * - check_num: int = <default> 💡 选中记录数
   * - del_data: str = <default> 💡 JSON array，删除时传给接口数据
   * - end_time: int = <default> 💡 结束时间戳
   * - file_behavior_type: int | str = <default> 💡 筛选类型，有多个则用逗号 ',' 隔开
   * - 💡 0: 所有
   * - 💡 1: 上传
   * - 💡 2: 浏览
   * - 💡 3: 星标
   * - 💡 4: 移动
   * - 💡 5: 标签
   * - 💡 6: <UNKNOWN>
   * - 💡 7: 删除
   * - isPullData: 'true' | 'false' = <default> 💡 是否下拉加载数据
   * - isShow: 0 | 1 = <default> 💡 是否显示
   * - last_data: str = <default> 💡 JSON object, e.g. '{"last_time":1700000000,"last_count":1,"total_count":200}'
   * - mode: str = <default> 💡 操作模式
   * - 💡 "show" 展示列表模式
   * - 💡 "select": 批量操作模式
   * - selectedRecords: str = <default> 💡 JSON array，选中记录 id 数组
   * - show_note_cal: 0 | 1 = <default>
   * - show_type: int = 0 💡 筛选类型，有多个则用逗号 ',' 隔开
   * - 💡 0: 所有
   * - 💡 1: 增、删、改、移动、上传、接收、设置标签等文件系统操作
   * - 💡 2: 浏览文件
   * - 💡 3: <UNKNOWN>
   * - 💡 4: account_security
   * - start_time: int = <default> 💡 开始时间戳
   * - tab_type: int = <default>
   * - total_count: int = <default> 💡 列表所有项数
   * - type: int = <default> 💡 类型
   */
  async lifeList(this: P115ClientBase, payload: number | string | Record<string, any> = 0, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/life/life_list`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { start: payload };
    if (typeof payload !== "object" || payload === null) payload = { start: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 罗列登录和增删改操作记录（最新几条）
   * GET https://life.115.com/api/1.0/web/1.0/life/recent_operations
   * .. note::
   * 为了实现分页拉取，需要指定 last_data 参数。只要上次返回的数据不为空，就会有这个值，直接使用即可
   * .. hint::
   * 引用：https://cdnres.115.com/life/m_r/web/static_v11.0/homepage/lifetime.js
   * - 'upload_file'          => '上传文件'   💡 上传文件(非图片) 文件类
   * - 'upload_image_file'    => '上传图片'   💡 上传文件(图片)   文件类
   * - 'backup_album'         => '备份相册'   💡 备份相册         文件类
   * - 'sync_communication'   => '同步通讯录' 💡 同步通讯录       文件类
   * - 'receive_files'        => '接收文件'   💡 接收文件         文件类
   * - 'star_file'            => '星标文件'   💡 星标文件         文件类
   * - 'radar_sharing'        => '雷达分享'   💡 雷达分享         文件类
   * - 'file_search'          => '文件搜索'   💡 文件搜索         文件类
   * - 'move_file'            => '移动文件'   💡 移动文件(非图片) 文件类
   * - 'move_image_file'      => '移动图片'   💡 移动文件(图片)   文件类
   * - 'browse_document'      => '浏览文档'   💡 浏览文档         信息预览类
   * - 'browse_video'         => '浏览视频'   💡 浏览视频         信息预览类
   * - 'browse_audio'         => '浏览音频'   💡 浏览音频         信息预览类
   * - 'browse_image'         => '浏览图片'   💡 浏览图片         信息预览类
   * - 'publish_record'       => '发布记录'   💡 发布记录         信息发布类
   * - 'publish_calendar'     => '发布日程'   💡 发布日程         信息发布类
   * - 'publish_home'         => '发布传说'   💡 发布传说         信息发布类
   * - 'account_security'     => '账号安全'   💡 账号安全         账号安全类
   * 一些筛选条件::
   * - 全部：type=0
   * - 上传文件：type=1&file_behavior_type=1
   * - 浏览文件：type=1&file_behavior_type=2
   * - 星标文件：type=1&file_behavior_type=3
   * - 移动文件：type=1&file_behavior_type=4
   * - 目录：type=1&file_behavior_type=5
   * - 备份：type=1&file_behavior_type=6
   * - 删除文件：type=1&file_behavior_type=7
   * - 账号安全：type=2
   * - 通讯录：type=3
   * - 其他：type=99
   * 一些类型分类::
   * .. code:: python
   * {
   * 'file':['upload_file', 'upload_image_file', 'backup_album', 'sync_communication',
   * 'receive_files', 'star_file', 'radar_sharing', 'file_search', 'move_file',
   * 'move_image_file', 'star_image', 'del_photo_image', 'del_similar_image',
   * 'generate_smart_albums', 'new_person_albums', 'del_person_albums',
   * 'generate_photo_story', 'share_photo', 'folder_rename', 'folder_label',
   * 'new_folder', 'copy_folder', 'delete_file'],
   * 'review':['browse_video', 'browse_document', 'browse_audio', 'browse_image'],
   * 'edit':['publish_record', 'publish_calendar', 'publish_home'],
   * 'safe':['account_security'],
   * 'cloud':[],
   * 'share': ['share_contact']
   * }
   * :payload:
   * - start: int = 0
   * - limit: int = 1_000
   * - check_num: int = <default> 💡 选中记录数
   * - del_data: str = <default> 💡 JSON array，删除时传给接口数据
   * - end_time: int = <default> 💡 结束时间戳
   * - file_behavior_type: int | str = <default> 💡 筛选类型，有多个则用逗号 ',' 隔开
   * - 💡 0: 所有
   * - 💡 1: 上传
   * - 💡 2: 浏览
   * - 💡 3: 星标
   * - 💡 4: 移动
   * - 💡 5: 标签
   * - 💡 6: <UNKNOWN>
   * - 💡 7: 删除
   * - isPullData: 'true' | 'false' = <default> 💡 是否下拉加载数据
   * - isShow: 0 | 1 = <default> 💡 是否显示
   * - last_data: str = <default> 💡 JSON object, e.g. '{"last_time":1700000000,"last_count":1,"total_count":200}'
   * - mode: str = <default> 💡 操作模式
   * - 💡 "show" 展示列表模式
   * - 💡 "select": 批量操作模式
   * - selectedRecords: str = <default> 💡 JSON array，选中记录 id 数组
   * - show_note_cal: 0 | 1 = <default>
   * - show_type: int = 0 💡 筛选类型，有多个则用逗号 ',' 隔开
   * - 💡 0: 所有
   * - 💡 1: 增、删、改、移动、上传、接收、设置标签等文件系统操作
   * - 💡 2: 浏览文件
   * - 💡 3: <UNKNOWN>
   * - 💡 4: account_security
   * - start_time: int = <default> 💡 开始时间戳
   * - tab_type: int = <default>
   * - total_count: int = <default> 💡 列表所有项数
   * - type: int = <default> 💡 类型
   */
  async lifeList2(this: P115ClientBase, payload: number | string | Record<string, any> = 0, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/life/recent_operations`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { start: payload };
    if (typeof payload !== "object" || payload === null) payload = { start: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取最近浏览记录
   * GET https://life.115.com/api/1.0/web/1.0/life/recent_browse
   * :payload:
   * - start: int = 0
   * - limit: int = 1000
   */
  async lifeRecentBrowse(this: P115ClientBase, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/life/recent_browse`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { start: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 切换备忘（记录/笔记/记事）、日记或日程的置顶状态
   * GET https://life.115.com/api/1.0/web/1.0/life/set_top
   * .. attention::
   * 这个接口会自动切换记录的置顶状态，但不支持手动指定是否置顶，只是在置顶和不置顶间来回切换。
   * :payload:
   * - relation_id: int | str 💡 备忘、日程或日记的 id
   * - type: int 💡 分类：2:备忘 3:日程 4:瞬间 5:日记
   */
  async lifeSetTop(this: P115ClientBase, payload: Record<string, any>, app = "web", baseUrl = "https://life.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/life/set_top`, base_url: baseUrl });
    return this.request(api, { params: payload });
  }
};
