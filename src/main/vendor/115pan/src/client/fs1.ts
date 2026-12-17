import { completeUrl } from "../util.ts";
import type { ClientBase } from "../client-base.ts";

type P115ClientBase = ClientBase;

export const fs1Methods = {

  // ========== File System API part 1 ==========

  /**
   * 批量设置文件或目录（显示时长等）
   * POST https://webapi.115.com/files/batch_edit
   * :payload:
   * - show_play_long[{fid}]: 0 | 1 = 1 💡 设置或取消显示时长
   */
  async fsBatchEdit(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/batch_edit`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 批量设置文件或目录（显示时长等）
   * POST https://proapi.115.com/android/files/batch_edit
   * :payload:
   * - show_play_long[{fid}]: 0 | 1 = 1 💡 设置或取消显示时长
   */
  async fsBatchEditApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/batch_edit`, base_url: baseUrl, app: app });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 显示属性，可获取文件或目录的统计信息（提示：但得不到根目录的统计信息，所以 cid 为 0 时无意义）
   * GET https://webapi.115.com/category/get
   * :payload:
   * - cid: int | str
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
   * - status: 0 | 1 = <default>
   */
  async fsCategoryGet(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/category/get`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 显示属性，可获取文件或目录的统计信息（提示：但得不到根目录的统计信息，所以 cid 为 0 时无意义）
   * GET https://proapi.115.com/android/2.0/category/get
   * :payload:
   * - cid: int | str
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
   */
  async fsCategoryGetApp(this: P115ClientBase, payload: number | string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/category/get`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 快捷入口列表（罗列所有的快捷入口）
   * GET https://webapi.115.com/category/shortcut
   * :payload:
   * - offset: int = 0
   * - limit: int = 1150
   */
  async fsCategoryShortcut(this: P115ClientBase, payload: number | string | Record<string, any> = 0, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/category/shortcut`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 把一个目录设置或取消为快捷入口（快捷入口需要是目录）
   * POST https://webapi.115.com/category/shortcut
   * :payload:
   * - file_id: int | str 目录 id，多个用逗号 "," 隔开
   * - op: "add" | "delete" | "top" = "add" 操作代码
   * - "add":    添加
   * - "delete": 删除
   * - "top":    置顶
   */
  async fsCategoryShortcutSet(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/category/shortcut`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 复制文件或目录
   * POST https://webapi.115.com/files/copy
   * .. caution::
   * ⚠️ 请不要并发执行，限制在 5 万个文件和目录以内
   * :payload:
   * - fid: int | str 💡 文件或目录 id，只接受单个 id
   * - fid[]: int | str
   * - ...
   * - fid[0]: int | str
   * - fid[1]: int | str
   * - ...
   * - pid: int | str = 0 💡 目标目录 id
   */
  async fsCopy(this: P115ClientBase, payload: number | string | Record<string, any> = 0, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/copy`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { fid: payload };
    if (typeof payload !== "object" || payload === null) payload = { fid: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 复制文件或目录
   * POST https://proapi.115.com/android/files/copy
   * .. caution::
   * ⚠️ 请不要并发执行，限制在 5 万个文件和目录以内
   * :payload:
   * - fid: int | str 💡 文件或目录的 id，多个用逗号 "," 隔开
   * - pid: int | str = 0 💡 目标目录 id
   */
  async fsCopyApp(this: P115ClientBase, payload: number | string | Record<string, any> = 0, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/copy`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { fid: payload };
    if (typeof payload !== "object" || payload === null) payload = { fid: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 修改封面，可以设置目录的封面，此接口是对 `fs_edit` 的封装
   */
  async fsCoverSet(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 修改封面，可以设置目录的封面，此接口是对 `fs_files_update_app` 的封装
   */
  async fsCoverSetApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 删除文件或目录
   * POST https://webapi.115.com/rb/delete
   * .. caution::
   * ⚠️ 请不要并发执行，限制在 5 万个文件和目录以内
   * .. caution::
   * 删除和（从回收站）还原是互斥的，同时最多只允许执行一个操作
   * .. caution::
   * 有超过 5 万个文件和文件夹时，不能直接执行删除。如果删除的只是文件，那么在接口响应时，涉及的文件，已经删除完毕；但如果是目录，那么接口响应时，后台可能还在执行，而删除是不可并发的，因此下一个删除任务执行失败时，只需要反复重试即可
   * :payload:
   * - fid: int | str 💡 文件或目录的 id，多个用逗号 "," 隔开
   * - fid[]: int | str
   * - ...
   * - fid[0]: int | str
   * - fid[1]: int | str
   * - ...
   * - ignore_warn: 0 | 1 = <default>
   * - from: int = <default>
   * - pid: int = <default>
   */
  async fsDelete(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/rb/delete`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { fid: payload };
    if (typeof payload !== "object" || payload === null) payload = { fid: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 删除文件或目录
   * POST https://proapi.115.com/android/rb/delete
   * .. caution::
   * ⚠️ 请不要并发执行，限制在 5 万个文件和目录以内
   * .. caution::
   * 删除和（从回收站）还原是互斥的，同时最多只允许执行一个操作
   * .. caution::
   * 有超过 5 万个文件和文件夹时，不能直接执行删除。如果删除的只是文件，那么在接口响应时，涉及的文件，已经删除完毕；但如果是目录，那么接口响应时，后台可能还在执行，而删除是不可并发的，因此下一个删除任务执行失败时，只需要反复重试即可
   * .. note::
   * 此接口还能删除 `aid=12` 下的文件，且不会经过回收站（`aid=7`），而是彻底删除（`aid=120`）
   * .. code:: python
   * from pathlib import Path
   * from itertools import batched
   * from p115client import P115Client
   * client = P115Client(Path("~/115-cookies.txt").expanduser())
   * while True:
   * fids = [info["fid"] for info in client.fs_files({"aid": 12, "limit": 1150, "show_dir": 0})["data"]]
   * if not fids:
   * break
   * client.fs_delete_app(fids)
   * :payload:
   * - file_ids: int | str 💡 文件或目录的 id，多个用逗号 "," 隔开
   * - user_id: int | str = <default> 💡 用户 id
   */
  async fsDeleteApp(this: P115ClientBase, payload: number | string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/rb/delete`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取文件或目录的备注
   * GET https://webapi.115.com/files/desc
   * :payload:
   * - file_id: int | str
   * - field: str = <default> 💡 可取示例值："pass"
   * - compat: 0 | 1 = 1
   * - new_html: 0 | 1 = <default>
   */
  async fsDesc(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/desc`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取文件或目录的备注
   * GET https://proapi.115.com/android/files/desc
   * :payload:
   * - file_id: int | str
   * - field: str = <default> 💡 可取示例值："pass"
   * - compat: 0 | 1 = 1
   * - new_html: 0 | 1 = <default>
   */
  async fsDescApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/android/files/desc`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 为文件或目录设置备注，最多允许 65535 个字节 (64 KB 以内)，此接口是对 `fs_edit` 的封装
   * .. hint::
   * 修改文件备注会更新文件的更新时间，即使什么也没改或者改为空字符串
   */
  async fsDescSet(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 为文件或目录设置备注，最多允许 65535 个字节 (64 KB 以内)，此接口是对 `fs_files_update_app` 的封装
   * .. hint::
   * 修改文件备注会更新文件的更新时间，即使什么也没改或者改为空字符串
   */
  async fsDescSetApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 由路径获取对应的 id（但只能获取目录，不能获取文件）
   * GET https://webapi.115.com/files/getid
   * :payload:
   * - path: str
   */
  async fsDirGetid(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/getid`, base_url: baseUrl });
    if (typeof payload === "string") payload = { path: payload };
    if (typeof payload !== "object" || payload === null) payload = { path: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 由路径获取对应的 id（但只能获取目录，不能获取文件）
   * GET https://proapi.115.com/android/files/getid
   * :payload:
   * - path: str
   */
  async fsDirGetidApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/getid`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { path: payload };
    if (typeof payload !== "object" || payload === null) payload = { path: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取图片的各种链接
   * GET https://webapi.115.com/files/document
   * .. note::
   * 即使文件格式不正确或者是一个目录，也可返回一些信息（包括 parent_id）
   * :payload:
   * - pickcode: str
   */
  async fsDocument(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/document`, base_url: baseUrl });
    if (typeof payload === "string") payload = { pickcode: payload };
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取图片的各种链接
   * GET https://proapi.115.com/android/files/document
   * .. note::
   * 即使文件格式不正确或者是一个目录，也可返回一些信息（包括 parent_id）
   * :payload:
   * - pickcode: str
   */
  async fsDocumentApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/document`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { pickcode: payload };
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 设置文件或目录（备注、标签、封面等）
   * POST https://webapi.115.com/files/edit
   * :payload:
   * - fid: int | str
   * - fid[]: int | str
   * - ...
   * - file_desc: str = <default> 💡 可以用 html
   * - file_label: int | str = <default> 💡 标签 id，多个用逗号 "," 隔开
   * - fid_cover: int | str = <default>  💡 封面图片的文件 id，多个用逗号 "," 隔开，如果要删除，值设为 0 即可
   * - show_play_long: 0 | 1 = <default> 💡 文件名称显示时长
   * - ...
   */
  async fsEdit(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/edit`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 批量设置文件或目录（备注、标签、封面等），此接口是对 `fs_edit` 的封装
   */
  async FsEditSet(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
  },
  /**
   * 批量设置文件或目录（备注、标签、封面等），此接口是对 `fs_files_update_app` 的封装
   */
  async FsEditSetApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
  },
  /**
   * 导出目录树
   * POST https://webapi.115.com/files/export_dir
   * :payload:
   * - file_ids: int | str   💡 多个用逗号 "," 隔开
   * - target: str = "U_1_0" 💡 导出目录树到这个目录
   * - layer_limit: int = <default> 💡 层级深度，自然数
   */
  async fsExportDir(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/export_dir`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { file_ids: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_ids: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 导出目录树
   * POST https://proapi.115.com/android/2.0/ufile/export_dir
   * :payload:
   * - file_ids: int | str   💡 多个用逗号 "," 隔开
   * - target: str = "U_1_0" 💡 导出目录树到这个目录
   * - layer_limit: int = <default> 💡 层级深度，自然数
   */
  async fsExportDirApp(this: P115ClientBase, payload: number | string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/ufile/export_dir`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { file_ids: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_ids: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取导出目录树的完成情况
   * GET https://webapi.115.com/files/export_dir
   * :payload:
   * - export_id: int | str = 0 💡 任务 id
   */
  async fsExportDirStatus(this: P115ClientBase, payload: number | string | Record<string, any> = 0, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/export_dir`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { export_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { export_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取导出目录树的完成情况
   * GET https://proapi.115.com/android/2.0/ufile/export_dir
   * :payload:
   * - export_id: int | str = 0 💡 任务 id
   */
  async fsExportDirStatusApp(this: P115ClientBase, payload: number | string | Record<string, any> = 0, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/ufile/export_dir`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { export_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { export_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取文件或目录的基本信息
   * GET https://webapi.115.com/files/get_info
   * .. caution::
   * 仅当文件的 aid 是 1（网盘文件）、12（瞬间文件） 或 120（永久删除文件） 时，才能用此接口获取信息，否则请用 `client.fs_file_skim` 或 `client.fs_supervision` 获取信息（只能获取比较简略的版本）。
   * 特别的，文件被移入回收站后，就不能用此接口获取信息了，除非将其还原或永久删除。
   * :payload:
   * - file_id: int | str 💡 文件或目录的 id，不能为 0，只能传 1 个 id，如果有多个只采用第一个
   */
  async fsFile(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/get_info`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取文件或目录的简略信息
   * GET https://webapi.115.com/files/file
   * .. note::
   * 如果需要查询到 id 特别多，请指定 `method="POST"`
   * :payload:
   * - file_id: int | str 💡 文件或目录的 id，不能为 0，多个用逗号 "," 隔开
   */
  async fsFileSkim(this: P115ClientBase, baseUrl = "http://web.api.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/file`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    return this.request(api);
  },
  /**
   * 获取目录中的文件列表和基本信息
   * GET https://webapi.115.com/files
   * .. hint::
   * 指定如下条件中任一，且 cur = 0 （默认），即可遍历搜索所在目录树
   * 1. cid=0 且 star=1
   * 2. suffix 为非空的字符串
   * 3. type 为正整数
   * 4. show_dir=0 且 cur=0（或不指定 cur）
   * .. hint::
   * 如果不指定或者指定的 cid 不存在，则会视为 cid=0 进行处理
   * 当指定 ``natsort=1`` 时，如果里面的数量较少时，可仅统计某个目录内的文件或目录总数，而不返回具体的文件信息
   * .. hint::
   * 当一个 cookies 被另一个更新的登录所失效，并不意味着这个 cookies 就直接不可用了。
   * 如果你使用的是 `proapi` 下的接口，则会让你重新登录。但是 `webapi`、`aps` 等之下的接口，却依然可以正常使用。具体哪些失效，哪些还正常，请自行试验总结。这就意味着可以设计一种同一设备多 cookies 做池的分流策略。
   * .. hint::
   * 对于普通的文件系统，我们只允许任何一个目录中不可有相同的名字，但是 115 网盘中却可能有重复：
   * - 目录和文件同名：文件和目录同名在 115 中不算是一个冲突
   * - 相同的目录名：转存可以导致同一目录下有多个相同名字的目录
   * - 相同的文件名：转存、离线和上传等，可以导致同一目录下有多个相同名字的文件
   * .. hint::
   * 如果文件或目录被置顶，会在整个文件列表的最前面
   * 在根目录下且 ``fc_mix=0`` 且是特殊名字 ("最近接收", "手机相册", "云下载", "我的时光记录")（即 ``sys_dir``），会在整个文件列表的最前面但在置顶之后，这时可从返回信息的 "sys_count" 字段知道数目
   * .. note::
   * 当 ``type=1`` 时，``suffix_type`` 的取值的含义：
   * - (不填): 全部
   * - 1: 文字（word，即 doc 和 docx 等）
   * - 2: 表格（excel，即 xls 和 xlsx 等）
   * - 3: 演示（ppt，即 ppt 和 pptx 等）
   * - 4: pdf
   * - 5: txt
   * - 6: xmind
   * - 7: 其它
   * :payload:
   * - cid: int | str = 0 💡 目录 id，对应 parent_id
   * - limit: int = 32 💡 分页大小，目前最大值是 1,150，以前是没限制的
   * - offset: int = 0 💡 分页开始的索引，索引从 0 开始计算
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
   * - asc: 0 | 1 = <default> 💡 是否升序排列。0:降序 1:升序
   * - code: int | str = <default>
   * - count_folders: 0 | 1 = 1 💡 统计文件数和目录数，好像也可以写成 ``countfolders``
   * - cur: 0 | 1 = <default> 💡 是否只搜索当前目录
   * - custom_order: 0 | 1 = <default> 💡 启用自定义排序，如果指定了 "asc"、"fc_mix"、"o" 中其一，则此参数会被自动设置为 1
   * - 0: 使用记忆排序（自定义排序失效）
   * - 1: 使用自定义排序（不使用记忆排序）
   * - 2: 自定义排序（非目录置顶）
   * - date: str = <default> 💡 筛选日期
   * - fc_mix: 0 | 1 = <default> 💡 是否目录和文件混合，如果为 0 则目录在前（目录置顶）
   * - fields: str = <default>
   * - hidden: 0 | 1 = <default>
   * - is_q: 0 | 1 = <default>
   * - is_share: 0 | 1 = <default>
   * - last_utime: int = <default> 💡 需传入一个时间戳
   * - min_size: int = 0 💡 最小的文件大小
   * - max_size: int = 0 💡 最大的文件大小
   * - natsort: 0 | 1 = <default> 💡 是否执行自然排序(natural sorting) 💡 natural sorting
   * - nf: str = <default> 💡 不要显示文件（即仅显示目录），但如果 show_dir=0，则此参数无效
   * - o: str = <default> 💡 用某字段排序
   * - "file_name": 文件名
   * - "file_size": 文件大小
   * - "file_type": 文件种类
   * - "user_utime": 修改时间
   * - "user_ptime": 创建时间
   * - "user_otime": 上一次打开时间
   * - oof_token: str = <default>
   * - qid: int | str = <default>
   * - r_all: 0 | 1 = <default>
   * - record_open_time: 0 | 1 = 1 💡 是否要记录目录的打开时间
   * - scid: int | str = <default>
   * - show_dir: 0 | 1 = 1 💡 是否显示目录，好像也可以写成 showdir
   * - snap: 0 | 1 = <default>
   * - source: str = <default>
   * - sys_dir: int | str = <default>
   * - star: 0 | 1 = <default> 💡 是否星标文件
   * - stdir: 0 | 1 = <default> 💡 筛选文件时，是否显示目录：1:展示 0:不展示
   * - suffix: str = <default> 💡 后缀名（优先级高于 `type`）
   * - suffix_type: int = <default>
   * - type: int = <default> 💡 文件类型
   * - 0: 全部（仅当前目录）
   * - 1: 文档
   * - 2: 图片
   * - 3: 音频
   * - 4: 视频
   * - 5: 压缩包
   * - 6: 软件/应用
   * - 7: 书籍
   * - 8: 其它
   * - 9: 相当于 8
   * - 10: 相当于 8
   * - 11: 相当于 8
   * - 12: ？？？
   * - 13: 相当于 3
   * - 14: ？？？
   * - 15: 图片和视频，相当于 2 和 4
   * - 16: ？？？
   * - 17~98: 相当于 8
   * - 99: 所有文件
   * - >=100: 相当于 8
   */
  async fsFiles(this: P115ClientBase, payload: number | string | Record<string, any> = 0, baseUrl = "http://web.api.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取目录中的文件列表和基本信息
   * GET https://proapi.115.com/android/2.0/ufile/files
   * .. hint::
   * 如果要遍历获取所有文件，需要指定 show_dir=0 且 cur=0（或不指定 cur），这个接口并没有 type=99 时获取所有文件的意义
   * .. note::
   * 如果 `app` 为 "wechatmini" 或 "alipaymini"，则相当于 ``P115Client.fs_files_app2()``
   * .. caution::
   * 这个接口有些问题，当 custom_order=1 时：
   * 1. 如果设定 limit=1 可能会报错
   * 2. fc_mix 无论怎么设置，都和 fc_mix=0 的效果相同（即目录总是置顶），但设置为 custom_order=2 就好了
   * .. hint::
   * 置顶无效，但可以知道是否置顶了。
   * 在根目录下且 fc_mix=0 且是特殊名字 ("最近接收", "手机相册", "云下载", "我的时光记录")，会在整个文件列表的最前面，这时可从返回信息的 "sys_count" 字段知道数目
   * :payload:
   * - cid: int | str = 0 💡 目录 id，对应 parent_id
   * - limit: int = 32 💡 分页大小，最大值不一定，看数据量，7,000 应该总是安全的，10,000 有可能报错，但有时也可以 20,000 而成功
   * - offset: int = 0 💡 分页开始的索引，索引从 0 开始计算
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
   * - asc: 0 | 1 = <default> 💡 是否升序排列。0:降序 1:升序
   * - code: int | str = <default>
   * - count_folders: 0 | 1 = 1 💡 统计文件数和目录数
   * - cur: 0 | 1 = <default>   💡 是否只显示当前目录
   * - custom_order: 0 | 1 | 2 = <default> 💡 是否使用记忆排序。如果指定了 "asc"、"fc_mix"、"o" 中其一，则此参数会被自动设置为 2
   * - 0: 使用记忆排序（自定义排序失效）
   * - 1: 使用自定义排序（不使用记忆排序）
   * - 2: 自定义排序（非目录置顶）
   * - date: str = <default> 💡 筛选日期
   * - fc_mix: 0 | 1 = <default> 💡 是否目录和文件混合，如果为 0 则目录在前（目录置顶）
   * - fields: str = <default>
   * - for: str = <default> 💡 文件格式，例如 "doc"
   * - hide_data: str = <default> 💡 是否返回文件数据
   * - is_q: 0 | 1 = <default>
   * - is_share: 0 | 1 = <default>
   * - min_size: int = 0 💡 最小的文件大小
   * - max_size: int = 0 💡 最大的文件大小
   * - natsort: 0 | 1 = <default> 💡 是否执行自然排序(natural sorting)
   * - nf: str = <default> 💡 不要显示文件（即仅显示目录），但如果 show_dir=0，则此参数无效
   * - o: str = <default> 💡 用某字段排序（未定义的值会被视为 "user_utime"）
   * - "file_name": 文件名
   * - "file_size": 文件大小
   * - "file_type": 文件种类
   * - "user_etime": 事件时间（无效，效果相当于 "user_utime"）
   * - "user_utime": 修改时间
   * - "user_ptime": 创建时间（无效，效果相当于 "user_utime"）
   * - "user_otime": 上一次打开时间（无效，效果相当于 "user_utime"）
   * - r_all: 0 | 1 = <default>
   * - record_open_time: 0 | 1 = 1 💡 是否要记录目录的打开时间
   * - scid: int | str = <default>
   * - show_dir: 0 | 1 = 1 💡 是否显示目录
   * - snap: 0 | 1 = <default>
   * - source: str = <default>
   * - sys_dir: int | str = <default> 💡 系统通用目录
   * - star: 0 | 1 = <default> 💡 是否星标文件
   * - stdir: 0 | 1 = <default> 💡 筛选文件时，是否显示目录：1:展示 0:不展示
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
   * - 8: 其它
   * - 9: 相当于 8
   * - 10: 相当于 8
   * - 11: 相当于 8
   * - 12: ？？？
   * - 13: ？？？
   * - 14: ？？？
   * - 15: 图片和视频，相当于 2 和 4
   * - >= 16: 相当于 8
   */
  async fsFilesApp(this: P115ClientBase, payload: number | string | Record<string, any> = 0, app = "android", baseUrl = "http://pro.api.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/ufile/files`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取目录中的文件列表和基本信息
   * GET https://proapi.115.com/android/files
   * .. hint::
   * 如果要遍历获取所有文件，需要指定 show_dir=0 且 cur=0（或不指定 cur），这个接口并没有 type=99 时获取所有文件的意义
   * .. caution::
   * 这个接口有些问题，当 custom_order=1 时：
   * 1. 如果设定 limit=1 可能会报错
   * 2. fc_mix 无论怎么设置，都和 fc_mix=0 的效果相同（即目录总是置顶），设置为 custom_order=2 也没用
   * :payload:
   * - cid: int | str = 0 💡 目录 id，对应 parent_id
   * - limit: int = 32 💡 分页大小，最大值不一定，看数据量，7,000 应该总是安全的，10,000 有可能报错，但有时也可以 20,000 而成功
   * - offset: int = 0 💡 分页开始的索引，索引从 0 开始计算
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
   * - asc: 0 | 1 = <default> 💡 是否升序排列。0:降序 1:升序
   * - code: int | str = <default>
   * - count_folders: 0 | 1 = 1 💡 统计文件数和目录数
   * - cur: 0 | 1 = <default> 💡 是否只搜索当前目录
   * - custom_order: 0 | 1 | 2 = <default> 💡 启用自定义排序，如果指定了 "asc"、"fc_mix"、"o" 中其一，则此参数会被自动设置为 2
   * - 0: 使用记忆排序（自定义排序失效）
   * - 1: 使用自定义排序（不使用记忆排序）
   * - 2: 自定义排序（非目录置顶）
   * - date: str = <default> 💡 筛选日期
   * - fc_mix: 0 | 1 = <default> 💡 是否目录和文件混合，如果为 0 则目录在前（目录置顶）
   * - fields: str = <default>
   * - for: str = <default> 💡 文件格式，例如 "doc"
   * - hide_data: str = <default> 💡 是否返回文件数据
   * - is_q: 0 | 1 = <default>
   * - is_share: 0 | 1 = <default>
   * - min_size: int = 0 💡 最小的文件大小
   * - max_size: int = 0 💡 最大的文件大小
   * - natsort: 0 | 1 = <default> 💡 是否执行自然排序(natural sorting)
   * - nf: str = <default> 💡 不要显示文件（即仅显示目录），但如果 show_dir=0，则此参数无效
   * - o: str = <default> 💡 用某字段排序（未定义的值会被视为 "user_utime"）
   * - "file_name": 文件名
   * - "file_size": 文件大小
   * - "file_type": 文件种类
   * - "user_etime": 事件时间（无效，效果相当于 "user_utime"）
   * - "user_utime": 修改时间
   * - "user_ptime": 创建时间（无效，效果相当于 "user_utime"）
   * - "user_otime": 上一次打开时间（无效，效果相当于 "user_utime"）
   * - r_all: 0 | 1 = <default>
   * - record_open_time: 0 | 1 = 1 💡 是否要记录目录的打开时间
   * - scid: int | str = <default>
   * - show_dir: 0 | 1 = 1 💡 是否显示目录
   * - snap: 0 | 1 = <default>
   * - source: str = <default>
   * - sys_dir: int | str = <default>
   * - star: 0 | 1 = <default> 💡 是否星标文件
   * - stdir: 0 | 1 = <default> 💡 筛选文件时，是否显示目录：1:展示 0:不展示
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
   * - 8: 其它
   * - 9: 相当于 8
   * - 10: 相当于 8
   * - 11: 相当于 8
   * - 12: ？？？
   * - 13: ？？？
   * - 14: ？？？
   * - 15: 图片和视频，相当于 2 和 4
   * - >= 16: 相当于 8
   */
  async fsFilesApp2(this: P115ClientBase, payload: number | string | Record<string, any> = 0, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取目录中的文件列表和基本信息
   * GET https://aps.115.com/natsort/files.php
   * .. caution::
   * 这个函数最多获取任何一种排序条件下的前 1201 条数据，当你的 `offset < 1201` 时，最多获取 `min(1201 - offset, limit)` 条数据
   * `o` 参数无效，效果只等于 "file_name"，而 `fc_mix` 和 `asc` 可用。从技术上来讲最多获取 2402 个文件和 2402 个目录，即你可以通过 asc 取 0 或者 1，来最多获取两倍于数量上限的不同条目，然后通过指定 `show_dir=0&cur=1` 和 `show_dir=1&nf=1` 来分别只获取文件或目录。但如果有置顶的条目，置顶条目总是出现，因此会使能获取到的不同条目总数变少
   * 当 `offset` >= 1201 或 >= 当前条件下的条目总数时，则相当于 `offset=0&fc_mix=1`，且置顶项不会置顶，且最多获取 1200 条数据
   * .. hint::
   * 文件或目录最多分别获取 max(1201, 2402 - 此类型被置顶的个数) 个，但对于文件，如果利用 type 或 suffix 进行筛选，则可以获得更多
   * 不过在我看来，只要一个目录内的节点数超过 2,400 个，则大概就没必要使用此接口
   * :payload:
   * - cid: int | str = 0 💡 目录 id，对应 parent_id
   * - limit: int = 32 💡 分页大小，最大值是 1,200
   * - offset: int = 0 💡 分页开始的索引，索引从 0 开始计算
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
   * - asc: 0 | 1 = <default> 💡 是否升序排列。0:降序 1:升序
   * - code: int | str = <default>
   * - count_folders: 0 | 1 = 1 💡 统计文件数和目录数
   * - cur: 0 | 1 = <default> 💡 是否只搜索当前目录
   * - custom_order: 0 | 1 = <default> 💡 启用自定义排序，如果指定了 "asc"、"fc_mix" 中其一，则此参数会被自动设置为 1
   * - 0: 使用记忆排序（自定义排序失效）
   * - 1: 使用自定义排序（不使用记忆排序）
   * - 2: 自定义排序（非目录置顶）
   * - date: str = <default> 💡 筛选日期
   * - fc_mix: 0 | 1 = <default> 💡 是否目录和文件混合，如果为 0 则目录在前（目录置顶）
   * - fields: str = <default>
   * - hide_data: str = <default> 💡 是否返回文件数据
   * - is_asc: 0 | 1 = <default>
   * - is_q: 0 | 1 = <default>
   * - is_share: 0 | 1 = <default>
   * - min_size: int = 0 💡 最小的文件大小
   * - max_size: int = 0 💡 最大的文件大小
   * - natsort: 0 | 1 = <default>
   * - order: str = <default>
   * - r_all: 0 | 1 = <default>
   * - record_open_time: 0 | 1 = 1 💡 是否要记录目录的打开时间
   * - scid: int | str = <default>
   * - show_dir: 0 | 1 = 1 💡 是否显示目录
   * - snap: 0 | 1 = <default>
   * - source: str = <default>
   * - sys_dir: int | str = <default>
   * - star: 0 | 1 = <default> 💡 是否星标文件
   * - stdir: 0 | 1 = <default> 💡 筛选文件时，是否显示目录：1:展示 0:不展示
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
   * - 8: 其它
   * - 9: 相当于 8
   * - 10: 相当于 8
   * - 11: 相当于 8
   * - 12: ？？？
   * - 13: 相当于 3
   * - 14: ？？？
   * - 15: 图片和视频，相当于 2 和 4
   * - 16: ？？？
   * - 17~98: 相当于 8
   * - 99: 所有文件
   * - >=100: 相当于 8
   */
  async fsFilesAps(this: P115ClientBase, payload: number | string | Record<string, any> = 0, baseUrl = "https://aps.115.com"): Promise<any> {
    const api = completeUrl({ path: `/natsort/files.php`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 新建空白 office 文件
   * POST https://webapi.115.com/files/blank_document
   * :payload:
   * - file_name: str      💡 文件名，不含后缀
   * - pid: int | str = 0  💡 目录 id，对应 parent_id
   * - type: 1 | 2 | 3 = 1 💡 1:Word文档(.docx) 2:Excel表格(.xlsx) 3:PPT文稿(.pptx)
   */
  async fsFilesBlankDocument(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/blank_document`, base_url: baseUrl });
    if (typeof payload === "string") payload = { file_name: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_name: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 查看是否有封面
   * GET https://webapi.115.com/files/cover
   * :payload:
   * - file_id: int | str 💡 文件或目录 id
   * - folder_as_file: 0 | 1 = <default>
   */
  async fsFilesCover(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/cover`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 是否生成封面
   * POST https://webapi.115.com/files/cover
   * :payload:
   * - file_id: int | str 💡 文件或目录 id
   * - show: 0 | 1 = 1
   */
  async fsFilesCoverSet(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/cover`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取目录中的图片列表和基本信息
   * GET https://webapi.115.com/files/imglist
   * .. danger::
   * 这个函数大概是有 bug 的，不推荐使用
   * .. attention::
   * 只能获取直属于 `cid` 所在目录的图片，不会遍历整个目录树
   * :payload:
   * - cid: int | str     💡 目录 id，对应 parent_id
   * - file_id: int | str 💡 不能是 0，可以不同于 `cid`，必须是任何一个有效的 id（单纯是被检查一下）
   * - limit: int = <default> 💡 最多返回数量
   * - offset: int = 0 💡 索引偏移，索引从 0 开始计算
   * - is_asc: 0 | 1 = <default> 💡 是否升序排列
   * - next: 0 | 1 = <default>
   * - order: str = <default> 💡 用某字段排序
   * - 文件名："file_name"
   * - 文件大小："file_size"
   * - 文件种类："file_type"
   * - 修改时间："user_utime"
   * - 创建时间："user_ptime"
   * - 上一次打开时间："user_otime"
   */
  async fsFilesImage(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/imglist`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取目录中的图片列表和基本信息
   * GET https://proapi.115.com/android/files/imglist
   * :payload:
   * - cid: int | str = 0 💡 目录 id，对应 parent_id
   * - limit: int = 32    💡 一页大小，建议控制在 <= 9000，不然会报错
   * - offset: int = 0    💡 索引偏移，索引从 0 开始计算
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
   * - cur: 0 | 1 = <default> 💡 只罗列当前目录
   * - o: str = <default> 💡 用某字段排序
   * - 文件名："file_name"
   * - 文件大小："file_size"
   * - 文件种类："file_type"
   * - 修改时间："user_utime"
   * - 创建时间："user_ptime"
   * - 上一次打开时间："user_otime"
   */
  async fsFilesImageApp(this: P115ClientBase, payload: number | string | Record<string, any> = 0, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/imglist`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取目录中的文件列表和基本信息
   * GET https://proapi.115.com/android/files/medialist
   * :payload:
   * - cid: int | str = 0 💡 目录 id，对应 parent_id
   * - limit: int = 32    💡 一页大小，建议控制在 <= 9000，不然会报错
   * - offset: int = 0    💡 索引偏移，索引从 0 开始计算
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
   * - cur: 0 | 1 = <default> 💡 只罗列当前目录
   * - o: str = <default> 💡 用某字段排序
   * - 文件名："file_name"
   * - 文件大小："file_size"
   * - 文件种类："file_type"
   * - 修改时间："user_utime"
   * - 创建时间："user_ptime"
   * - 上一次打开时间："user_otime"
   * - type: int = 0 💡 文件类型
   * - 0: 相当于 2
   * - 1: 文档
   * - 2: 图片
   * - 3: 音频
   * - 4: 视频
   * - 5: 压缩包
   * - 6: 软件/应用
   * - 7: 书籍
   * - ...: > 7 则相当于 1，< 0 则是全部文件
   */
  async fsFilesMediaApp(this: P115ClientBase, payload: number | string | Record<string, any> = 0, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/medialist`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    if (typeof payload !== "object" || payload === null) payload = { cid: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取目录中某个文件类型的扩展名的（去重）列表
   * GET https://webapi.115.com/files/get_second_type
   * :payload:
   * - cid: int | str = 0 💡 目录 id，对应 parent_id
   * - type: int = 1 💡 文件类型
   * - 1: 文档
   * - 2: 图片
   * - 3: 音频
   * - 4: 视频
   * - 5: 压缩包
   * - 6: 软件/应用
   * - 7: 书籍
   * - file_label: int | str = <default> 💡 标签 id，多个用逗号 "," 隔开
   */
  async fsFilesSecondType(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/get_second_type`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { type: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取目录中某个文件类型的扩展名的（去重）列表
   * GET https://proapi.115.com/android/2.0/ufile/get_second_type
   * :payload:
   * - cid: int | str = 0 💡 目录 id，对应 parent_id
   * - type: int = 1 💡 文件类型
   * - 1: 文档
   * - 2: 图片
   * - 3: 音频
   * - 4: 视频
   * - 5: 压缩包
   * - 6: 软件/应用
   * - 7: 书籍
   * - file_label: int | str = <default> 💡 标签 id，多个用逗号 "," 隔开
   */
  async fsFilesSecondTypeApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/ufile/get_second_type`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { type: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 设置（若干个）文件或目录（名字、备注、标签等）
   * POST https://proapi.115.com/android/files/update
   * :payload:
   * - file_id: int | str
   * - file_id[]: int | str
   * - ...
   * - file_id[0]: int | str
   * - file_id[1]: int | str
   * - ...
   * - file_desc: str = <default> 💡 可以用 html
   * - file_label: int | str = <default> 💡 标签 id，多个用逗号 "," 隔开
   * - file_name: str = <default>        💡 文件或目录名
   * - fid_cover: int | str = <default>  💡 封面图片的文件 id，多个用逗号 "," 隔开，如果要删除，值设为 0 即可
   * - show_play_long: 0 | 1 = <default> 💡 文件名称显示时长
   * - ...
   */
  async fsFilesUpdateApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/update`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取目录内文件总的播放时长
   * POST https://aps.115.com/getFolderPlaylong
   * :payload:
   * - folder_ids: int | str 💡 目录 id，多个用逗号 "," 隔开
   */
  async fsFolderPlaylong(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://aps.115.com"): Promise<any> {
    const api = completeUrl({ path: `/getFolderPlaylong`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { folder_ids: payload };
    if (typeof payload !== "object" || payload === null) payload = { folder_ids: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 显示或取消目录内文件总的播放时长，此接口是对 `fs_batch_edit` 的封装
   * :param ids: 一个或多个文件或目录的 id
   * :param is_set: 是否显示时长
   * :return: 返回成功状态
   */
  async fsFolderPlaylongSet(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 设置文件或目录，或者创建目录
   * POST https://proapi.115.com/android/folder/update
   * .. note::
   * 如果提供了 `cid` 和 `name`，则表示对 `cid` 对应的文件或目录进行改名，否则创建目录
   * :payload:
   * - name: str 💡 名字
   * - pid: int | str = 0 💡 在此目录 id 下创建目录
   * - aid: int = 1 💡 area_id
   * - cid: int = <default> 💡 文件或目录的 id，优先级高于 `pid`
   * - user_id: int | str = <default> 💡 用户 id
   * - ...
   */
  async fsFolderUpdateApp(this: P115ClientBase, payload: Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/folder/update`, base_url: baseUrl, app: app });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 隐藏或者取消隐藏某些文件或目录
   * POST https://webapi.115.com/files/hiddenfiles
   * :payload:
   * - fid[0]: int | str
   * - fid[1]: int | str
   * - ...
   * - hidden: 0 | 1 = 1
   */
  async fsHide(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/hiddenfiles`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 隐藏或者取消隐藏某些文件或目录
   * POST https://proapi.115.com/android/files/hiddenfiles
   * :payload:
   * - fid: int | str 💡 文件或目录的 id，多个用逗号 "," 隔开
   * - hidden: 0 | 1 = 1
   */
  async fsHideApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/hiddenfiles`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 切换隐藏模式
   * POST https://115.com/?ct=hiddenfiles&ac=switching
   * .. tip::
   * 开启隐藏模式时，需要提供安全密钥，关闭时则不需要
   * .. tip::
   * 这个接口必须提供安全密钥。如果不提供，则默认使用 "000000"，在不必要的情况下，完全可以把安全密钥设为这个值
   * .. note::
   * 这个接口会返回一个 "token" 字段，可以提供给某些接口，作为通过安全密钥验证的凭证
   * :payload:
   * - safe_pwd: str = "000000" 💡 安全密钥
   * - show: 0 | 1 = <default>  💡 是否开启隐藏模式：0:关闭 1:开启
   * - valid_type: int = <default>
   */
  async fsHiddenSwitch(this: P115ClientBase, baseUrl = "https://115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "hiddenfiles", ac: "switching" } });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 切换隐藏模式
   * GET https://proapi.115.com/android/files/hiddenswitch
   * .. note::
   * 可以在设置中的【账号安全/安全密钥】页面下，关闭【文件(隐藏模式/清空删除回收站)】的按钮，就不需要传安全密钥了
   * :payload:
   * - safe_pwd: str = "000000" 💡 安全密钥，值为实际安全密钥的 md5 哈希值
   * - show: 0 | 1 = <default>  💡 是否开启隐藏模式：0:关闭 1:开启
   * - token: str = <default>   💡 令牌，调用 `P115client.user_security_key_check()` 获得，可以不传
   */
  async fsHiddenSwitchApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/hiddenswitch`, base_url: baseUrl, app: app });
    return this.request(api, { params: payload });
  },
  /**
   * 获取文件的观看历史，主要用于视频
   * GET https://webapi.115.com/files/history
   * :payload:
   * - pick_code: str
   * - fetch: str = "one"
   * - category: int = 1
   * - share_id: int | str = <default>
   */
  async fsHistory(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/history`, base_url: baseUrl });
    if (typeof payload === "string") payload = { pick_code: payload };
    if (typeof payload !== "object" || payload === null) payload = { pick_code: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取历史记录
   * GET https://proapi.115.com/android/history
   * :payload:
   * - pick_code: str
   * - fetch: str = "one"
   * - category: int = 1
   * - share_id: int | str = <default>
   */
  async fsHistoryApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/history`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { pick_code: payload };
    if (typeof payload !== "object" || payload === null) payload = { pick_code: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 清空历史记录
   * POST https://webapi.115.com/history/clean
   * :payload:
   * - type: int | str = 0 💡 类型（？？表示还未搞清楚），多个用逗号 "," 隔开
   * - 全部: 0
   * - ？？: 1（大概和接收有关）
   * - 离线下载: 2
   * - 播放视频: 3
   * - 上传: 4
   * - ？？: 5
   * - ？？: 6（似乎是一些在离线、转存等过程中有重名的目录）
   * - 接收: 7
   * - 移动: 8
   * - with_file: 0 | 1 = 0 💡 是否同时删除文件
   */
  async fsHistoryClean(this: P115ClientBase, payload: number | string | Record<string, any> = 0, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/history/clean`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { type: payload };
    if (typeof payload !== "object" || payload === null) payload = { type: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 删除历史记录
   * POST https://webapi.115.com/history/delete
   * :payload:
   * - id: int | str 💡 多个用逗号 "," 隔开
   * - with_file: 0 | 1 = 0
   */
  async fsHistoryDelete(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/history/delete`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 删除历史记录
   * POST https://proapi.115.com/android/history/delete
   * :payload:
   * - id: int | str 💡 多个用逗号 "," 隔开
   * - with_file: 0 | 1 = 0
   */
  async fsHistoryDeleteApp(this: P115ClientBase, payload: number | string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/history/delete`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 清空历史记录
   * POST https://proapi.115.com/android/history/clean
   * :payload:
   * - type: int | str = 0 💡 类型（？？表示还未搞清楚），多个用逗号 "," 隔开
   * - 全部: 0
   * - ？？: 1（大概和接收有关）
   * - 离线下载: 2
   * - 播放视频: 3
   * - 上传: 4
   * - ？？: 5
   * - ？？: 6（似乎是一些在离线、转存等过程中有重名的目录）
   * - 接收: 7
   * - 移动: 8
   * - with_file: 0 | 1 = 0
   */
  async fsHistoryCleanApp(this: P115ClientBase, payload: number | string | Record<string, any> = 0, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/history/clean`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { type: payload };
    if (typeof payload !== "object" || payload === null) payload = { type: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 历史记录列表
   * GET https://webapi.115.com/history/list
   * :payload:
   * - offset: int = 0
   * - limit: int = 1150
   * - played_end: 0 | 1 = <default> 💡 是否已经播放完
   * - type: int = <default> 💡 类型（？？表示还未搞清楚），多个用逗号 "," 隔开
   * - 全部: 0
   * - ？？: 1（大概和接收有关）
   * - 离线下载: 2
   * - 播放视频: 3
   * - 上传: 4
   * - ？？: 5
   * - ？？: 6（似乎是一些在离线、转存等过程中有重名的目录）
   * - 接收: 7
   * - 移动: 8
   */
  async fsHistoryList(this: P115ClientBase, payload: number | string | Record<string, any> = 0, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/history/list`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 历史记录列表
   * GET https://proapi.115.com/android/history/list
   * :payload:
   * - offset: int = 0
   * - limit: int = 1150
   * - played_end: 0 | 1 = <default>
   * - type: int = <default> 💡 类型（？？表示还未搞清楚），多个用逗号 "," 隔开
   * - 全部: 0
   * - ？？: 1（大概和接收有关）
   * - 离线下载: 2
   * - 播放视频: 3
   * - 上传: 4
   * - ？？: 5
   * - ？？: 6（似乎是一些在离线、转存等过程中有重名的目录）
   * - 接收: 7
   * - 移动: 8
   */
  async fsHistoryListApp(this: P115ClientBase, payload: number | string | Record<string, any> = 0, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/history/list`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 最近移动记录
   * GET https://webapi.115.com/history/move_target_list
   * .. tip::
   * 使用这个方法，甚至可以随时获取近期有文件移入的目录，可以部分代替 115 生活的移动事件的使用
   * :payload:
   * - cid: int | str = 0 💡 目录 id，对应 parent_id
   * - limit: int = 1150 💡 分页大小，最大值不一定，看数据量，7,000 应该总是安全的，10,000 有可能报错，但有时也可以 20,000 而成功
   * - offset: int = 0 💡 分页开始的索引，索引从 0 开始计算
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
   * - asc: 0 | 1 = <default> 💡 是否升序排列。0:降序 1:升序
   * - custom_order: 0 | 1 | 2 = <default> 💡 是否使用记忆排序。如果指定了 "asc"、"fc_mix"、"o" 中其一，则此参数会被自动设置为 2
   * - 0: 使用记忆排序（自定义排序失效）
   * - 1: 使用自定义排序（不使用记忆排序）
   * - 2: 自定义排序（非目录置顶）
   * - date: str = <default> 💡 筛选日期
   * - min_size: int = 0 💡 最小的文件大小
   * - max_size: int = 0 💡 最大的文件大小
   * - natsort: 0 | 1 = <default> 💡 是否执行自然排序(natural sorting)
   * - nf: str = <default> 💡 不要显示文件（即仅显示目录），但如果 show_dir=0，则此参数无效
   * - o: str = <default> 💡 用某字段排序（未定义的值会被视为 "user_utime"）
   * - "file_name": 文件名
   * - "file_size": 文件大小
   * - "file_type": 文件种类
   * - "user_etime": 事件时间（无效，效果相当于 "user_utime"）
   * - "user_utime": 修改时间
   * - "user_ptime": 创建时间（无效，效果相当于 "user_utime"）
   * - "user_otime": 上一次打开时间（无效，效果相当于 "user_utime"）
   * - qid: int = <default>
   * - search_value: str = <default> 💡 搜索文本
   * - show_dir: 0 | 1 = 1 💡 是否显示目录
   * - snap: 0 | 1 = <default>
   * - source: str = <default>
   */
  async fsHistoryMoveTargetList(this: P115ClientBase, payload: number | string | Record<string, any> = 0, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/history/move_target_list`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 接收列表
   * GET https://webapi.115.com/history/receive_list
   * :payload:
   * - offset: int = 0
   * - limit: int = 1150
   */
  async fsHistoryReceiveList(this: P115ClientBase, payload: number | string | Record<string, any> = 0, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/history/receive_list`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 接收列表
   * GET https://proapi.115.com/android/history/receive_list
   * :payload:
   * - offset: int = 0
   * - limit: int = 1150
   */
  async fsHistoryReceiveListApp(this: P115ClientBase, payload: number | string | Record<string, any> = 0, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/history/receive_list`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 更新文件的观看历史，主要用于视频
   * POST https://webapi.115.com/files/history
   * :payload:
   * - pick_code: str     💡 文件的提取码
   * - op: str = "update" 💡 操作类型，具体有哪些还需要再研究
   * - category: int = 1
   * - definition: int = <default> 💡 视频清晰度
   * - share_id: int | str = <default>
   * - time: int = <default> 💡 播放时间点（用来向服务器同步播放进度）
   * - watch_end: int = <default> 💡 视频是否播放播放完毕 0:未完毕 1:完毕
   * - ...（其它未找全的参数）
   */
  async fsHistorySet(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/history`, base_url: baseUrl });
    if (typeof payload === "string") payload = { pick_code: payload };
    if (typeof payload !== "object" || payload === null) payload = { pick_code: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 更新文件的观看历史，主要用于视频
   * POST https://proapi.115.com/android/history
   * :payload:
   * - pick_code: str     💡 文件的提取码
   * - op: str = "update" 💡 操作类型，具体有哪些还需要再研究
   * - category: int = 1
   * - definition: int = <default> 💡 视频清晰度
   * - share_id: int | str = <default>
   * - time: int = <default> 💡 播放时间点（用来向服务器同步播放进度）
   * - watch_end: int = <default> 💡 视频是否播放播放完毕 0:未完毕 1:完毕
   * - ...（其它未找全的参数）
   */
  async fsHistorySetApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/hiddenswitch`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { pick_code: payload };
    if (typeof payload !== "object" || payload === null) payload = { pick_code: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取图片的各种链接
   * GET https://webapi.115.com/files/image
   * :payload:
   * - pickcode: str
   */
  async fsImage(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/image`, base_url: baseUrl });
    if (typeof payload === "string") payload = { pickcode: payload };
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取图片的分辨率等信息
   * POST https://imgjump.115.com/getimgdata_url
   * :payload:
   * - imgurl: str 💡 图片的访问链接
   */
  async fsImagedata(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://imgjump.115.com"): Promise<any> {
    const api = completeUrl({ path: `/getimgdata_url`, base_url: baseUrl });
    if (typeof payload === "string") payload = { imgurl: payload };
    if (typeof payload !== "object" || payload === null) payload = { imgurl: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取当前已用空间、可用空间、登录设备等信息
   * GET https://webapi.115.com/files/index_info
   * :payload:
   * - count_space_nums: 0 | 1 = 0 💡 是否获取明细：0:包含各种类型文件的数量统计 1:包含登录设备列表
   */
  async fsIndexInfo(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/index_info`, base_url: baseUrl });
    return this.request(api, { params: payload });
  },
  /**
   * 添加标签（可以接受多个）
   * POST https://webapi.115.com/label/add_multi
   * :payload:
   * - name: str 💡 格式为 "{label_name}" 或 "{label_name}\x07{color}"，例如 "tag\x07#FF0000"（中间有个 "\\x07"）
   * - name[]: str
   * - ...
   */
  async fsLabelAdd(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/label/add_multi`, base_url: baseUrl });
    if (typeof payload === "string") payload = { id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 添加标签（可以接受多个）
   * POST https://proapi.115.com/android/label/add_multi
   * :payload:
   * - name: str 💡 格式为 "{label_name}" 或 "{label_name}\x07{color}"，例如 "tag\x07#FF0000"（中间有个 "\\x07"）
   * - name[]: str
   * - ...
   */
  async fsLabelAddApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/label/add_multi`, base_url: baseUrl, app: app });
    if (typeof payload === "string") payload = { id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 删除标签
   * POST https://webapi.115.com/label/delete
   * :payload:
   * - id: int | str 💡 标签 id，多个用逗号 "," 隔开
   */
  async fsLabelDel(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/label/delete`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 删除标签
   * POST https://proapi.115.com/android/label/delete
   * :payload:
   * - id: int | str 💡 标签 id，多个用逗号 "," 隔开
   */
  async fsLabelDelApp(this: P115ClientBase, payload: number | string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/label/delete`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    if (typeof payload !== "object" || payload === null) payload = { id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 编辑标签
   * POST https://webapi.115.com/label/edit
   * :payload:
   * - id: int | str 💡 标签 id
   * - name: str = <default>  💡 标签名
   * - color: str = <default> 💡 标签颜色，支持 css 颜色语法
   * - sort: int = <default>  💡 序号
   */
  async fsLabelEdit(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/label/edit`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 编辑标签
   * POST https://proapi.115.com/android/label/edit
   * :payload:
   * - id: int | str 💡 标签 id
   * - name: str = <default>  💡 标签名
   * - color: str = <default> 💡 标签颜色，支持 css 颜色语法
   * - sort: int = <default>  💡 序号
   */
  async fsLabelEditApp(this: P115ClientBase, payload: Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/label/edit`, base_url: baseUrl, app: app });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 罗列标签列表（如果要获取做了标签的文件列表，用 `fs_search` 接口）
   * GET https://webapi.115.com/label/list
   * :payload:
   * - offset: int = 0 💡 索引偏移，从 0 开始
   * - limit: int = 11500 💡 最多返回数量
   * - keyword: str = <default> 💡 搜索关键词
   * - sort: "name" | "update_time" | "create_time" = <default> 💡 排序字段
   * - 名称: "name"
   * - 添加时间: "create_time"
   * - 修改时间: "update_time"
   * - order: "asc" | "desc" = <default> 💡 排序顺序："asc"(升序), "desc"(降序)
   */
  async fsLabelList(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/label/list`, base_url: baseUrl });
    if (typeof payload === "string") payload = { keyword: payload };
    if (typeof payload !== "object" || payload === null) payload = { keyword: payload };
    return this.request(api, { params: payload });
  }
};
