import { completeUrl } from "../util.ts";
import type { ClientBase } from "../client-base.ts";
import { rsaEncrypt, rsaDecrypt } from "../cipher.ts";

type P115ClientBase = ClientBase;

export const downloadExtractMethods = {

  // ========== Download API ==========

  /**
   * 获取待下载的目录列表
   * GET https://proapi.115.com/app/chrome/downfolders
   * .. note::
   * 一页最多可获取 3000 条记录
   * :payload:
   * - pickcode: str 💡 提取码
   * - page: int = 1 💡 第几页
   */
  async downloadFolders(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/app/chrome/downfolders` });
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取待下载的文件列表
   * GET https://proapi.115.com/app/chrome/downfiles
   * .. note::
   * 一页最多可获取 3000 条记录，不提供文件名
   * :payload:
   * - pickcode: str 💡 提取码
   * - page: int = 1 💡 第几页
   */
  async downloadFiles(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/app/chrome/downfiles` });
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取待下载的文件列表
   * GET https://proapi.115.com/android/folder/downfolder
   * .. caution::
   * 一次性拉完，当文件过多时，会报错
   * :payload:
   * - pickcode: str 💡 提取码
   */
  async downloadDownfolderApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/folder/downfolder`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取文件的下载链接，此接口是对 `download_url_app` 的封装
   * .. note::
   * 获取的直链中，部分查询参数的解释：
   * - ``t``: 过期时间戳
   * - ``u``: 用户 id
   * - ``c``: 允许同时打开次数，如果为 0，则是无限次数
   * - ``f``: 请求时要求携带请求头
   * - 如果为空，则无要求
   * - 如果为 1，则需要 user-agent（和请求直链时的一致）
   * - 如果为 3，则需要 user-agent（和请求直链时的一致） 和 Cookie（由请求直链时的响应所返回的 Set-Cookie 响应头）
   * :param pickcode: 提取码
   * :param strict: 如果为 True，当目标是目录时，会抛出 IsADirectoryError 异常
   * :param user_agent: 如果不为 None，则作为请求头 "user-agent" 的值
   * :param app: 使用此设备的接口
   * :param async_: 是否异步
   * :param request_kwargs: 其余请求参数
   * :return: 下载链接
   */
  async downloadUrl(this: P115ClientBase, pickcode: string, strict = true, app = "chrome"): Promise<any> {
    const resp = await (this as any).downloadUrlApp({ pickcode }, app);
    const info = resp?.["data"]?.[pickcode];
    if (!info) throw Object.assign(new Error(`no such pickcode: ${pickcode}, with response ${JSON.stringify(resp)}`), { code: "ENOENT" });
    const urlInfo = info["url"];
    if (strict && !urlInfo) throw Object.assign(new Error(`${pickcode} is a directory`), { code: "EISDIR" });
    return {
      url: urlInfo ? (typeof urlInfo === "string" ? urlInfo : urlInfo["url"] ?? "") : "",
      id: parseInt(info["fid"] ?? "0"),
      pickcode,
      name: info["fn"] ?? "",
      size: parseInt(info["fs"] ?? "0"),
      sha1: info["sha1"] ?? "",
      is_dir: !urlInfo,
      headers: info["header"] ?? {},
    };
  },
  /**
   * 批量获取文件的下载链接，此接口是对 `download_url_app` 的封装
   * .. note::
   * 获取的直链中，部分查询参数的解释：
   * - ``t``: 过期时间戳
   * - ``u``: 用户 id
   * - ``c``: 允许同时打开次数，如果为 0，则是无限次数
   * - ``f``: 请求时要求携带请求头
   * - 如果为空，则无要求
   * - 如果为 1，则需要 user-agent（和请求直链时的一致）
   * - 如果为 3，则需要 user-agent（和请求直链时的一致） 和 Cookie（由请求直链时的响应所返回的 Set-Cookie 响应头）
   * :param pickcodes: 提取码，多个用逗号 "," 隔开
   * :param strict: 如果为 True，当目标是目录时，会直接忽略
   * :param user_agent: 如果不为 None，则作为请求头 "user-agent" 的值
   * :param async_: 是否异步
   * :param request_kwargs: 其余请求参数
   * :return: 一批下载链接
   */
  async downloadUrls(this: P115ClientBase, pickcodes: string | string[], strict = true, app = "chrome"): Promise<Record<string, any>> {
    const codes = Array.isArray(pickcodes) ? pickcodes : [pickcodes];
    const resp = await (this as any).downloadUrlApp({ pickcode: codes.join(",") }, app);
    const result: Record<string, any> = {};
    for (const pickcode of codes) {
      const info = resp?.["data"]?.[pickcode];
      if (!info) continue;
      const urlInfo = info["url"];
      if (strict && !urlInfo) continue;
      result[pickcode] = {
        url: urlInfo ? (typeof urlInfo === "string" ? urlInfo : urlInfo["url"] ?? "") : "",
        id: parseInt(info["fid"] ?? "0"),
        pickcode,
        name: info["fn"] ?? "",
        size: parseInt(info["fs"] ?? "0"),
        sha1: info["sha1"] ?? "",
        is_dir: !urlInfo,
        headers: info["header"] ?? {},
      };
    }
    return result;
  },
  /**
   * 获取文件的下载链接
   * POST https://proapi.115.com/app/chrome/downurl
   * .. note::
   * `app` 为 "chrome" 时，支持一次获取多个提取码对应的下载链接，但是每多一个提取码，大概多耗时 50 ms，猜测服务端也是逐个从某个服务获取下载链接的。
   * 如果 `app` 为 "chrome"，则仅支持 `aid=1` 的提取码获取下载链接（以前是不限制 aid 的，这样甚至可以获取已经删除的文件的下载链接）；否则，还支持 `aid=12` 的下载链接。
   * :payload:
   * - pickcode: str 💡 如果 `app` 为 "chrome"，则可以接受多个，多个用逗号 "," 隔开
   */
  async downloadUrlApp(this: P115ClientBase, payload: string | Record<string, any>, app = "chrome", baseUrl = "https://proapi.115.com"): Promise<any> {
    let api: string;
    let requestPayload: Record<string, any>;
    if (typeof payload !== "object" || payload === null) {
      requestPayload = { pickcode: payload };
    } else {
      requestPayload = payload;
    }
    if (app === "chrome") {
      api = completeUrl({ path: `/app/chrome/downurl`, base_url: baseUrl });
      // This endpoint uses RSA encryption: payload is RSA-encrypted and sent as form field `data`
      const encryptedData = rsaEncrypt(JSON.stringify(requestPayload));
      const resp = await this.request(api, { method: "POST", data: { data: encryptedData } });
      if (resp && resp.state === true && resp.data) {
        const decoded: Record<string, any> = JSON.parse(rsaDecrypt(resp.data).toString("utf-8"));
        // Normalize to { data: { [pickcode]: { fn, fs, fid, sha1, url, header } } }
        const normalized: Record<string, any> = {};
        for (const [fid, info] of Object.entries(decoded) as [string, any][]) {
          const pc: string = info.pick_code ?? info.pickcode ?? "";
          if (pc) {
            normalized[pc] = {
              fid,
              fn: info.file_name ?? "",
              fs: info.file_size ?? "0",
              sha1: info.sha1 ?? "",
              url: info.url,
              header: info.header ?? {},
            };
          }
        }
        return { state: true, data: normalized };
      }
      return resp;
    } else {
      api = completeUrl({ path: `/2.0/ufile/download`, base_url: baseUrl, app });
      const appPayload = { ...requestPayload };
      if (!("pick_code" in appPayload) && "pickcode" in appPayload) {
        appPayload["pick_code"] = appPayload["pickcode"];
      }
      return this.request(api, { method: "POST", data: appPayload });
    }
  },
  /**
   * 获取文件的下载链接（网页版接口）
   * GET https://webapi.115.com/files/download
   * .. note::
   * 最大允许下载 200 MB 的文件，即使文件违规，或者 `aid=12`，也可以正常下载
   * :payload:
   * - pickcode: str
   * - dl: int = <default>
   */
  async downloadUrlWeb(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/download`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取文件的下载链接（网页版接口）
   * GET https://115.com/?ct=download&ac=video
   * .. note::
   * 最大允许下载 200 MB 的文件，即使文件已被删除，也可以正常下载
   * :payload:
   * - pickcode: str
   */
  async downloadUrlWeb2(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "download", ac: "video" } });
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { params: payload });
  },

  // ========== Extraction API ==========

  /**
   * 解压缩到某个目录，推荐直接用封装函数 `extract_file`
   * POST https://webapi.115.com/files/add_extract_file
   * :payload:
   * - pick_code: str
   * - extract_file: str = ""
   * - extract_dir: str = ""
   * - extract_file[]: str
   * - extract_file[]: str
   * - ...
   * - to_pid: int | str = 0
   * - paths: str = "文件"
   */
  async extractAddFile(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/add_extract_file`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 解压缩到某个目录，推荐直接用封装函数 `extract_file`
   * POST https://proapi.115.com/android/2.0/ufile/add_extract_file
   * :payload:
   * - pick_code: str
   * - extract_file: str = ""
   * - extract_dir: str = ""
   * - extract_file[]: str
   * - extract_file[]: str
   * - ...
   * - to_pid: int | str = 0
   * - paths: str = "文件"
   */
  async extractAddFileApp(this: P115ClientBase, payload: Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/ufile/add_extract_file`, base_url: baseUrl, app: app });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取压缩包中文件的下载链接
   * :param pickcode: 压缩包的提取码
   * :param path: 文件在压缩包中的路径
   * :param user_agent: 如果不为 None，则作为请求头 "user-agent" 的值
   * :param async_: 是否异步
   * :param request_kwargs: 其余请求参数
   * :return: 下载链接
   */
  async extractDownloadUrl(this: P115ClientBase, pickcode: string, path: string, app = "android"): Promise<any> {
    const payload = { pick_code: pickcode, full_name: path };
    let resp: any;
    if (app === "web" || app === "desktop" || app === "harmony") {
      resp = await (this as any).extractDownloadUrlWeb(payload);
    } else {
      resp = await (this as any).extractDownloadUrlApp(payload, app);
    }
    const name = path.split("/").filter(Boolean).pop() ?? path;
    const urlInfo = resp?.["data"]?.["url"];
    return {
      url: typeof urlInfo === "string" ? urlInfo : urlInfo?.["url"] ?? "",
      name,
    };
  },
  /**
   * 获取压缩包中文件的下载链接
   * GET https://proapi.115.com/android/2.0/ufile/extract_down_file
   * :payload:
   * - pick_code: str
   * - full_name: str
   * - dl: int = <default>
   */
  async extractDownloadUrlApp(this: P115ClientBase, payload: Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/ufile/extract_down_file`, base_url: baseUrl, app: app });
    return this.request(api, { params: payload });
  },
  /**
   * 获取压缩包中文件的下载链接
   * GET https://webapi.115.com/files/extract_down_file
   * :payload:
   * - pick_code: str
   * - full_name: str
   */
  async extractDownloadUrlWeb(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/extract_down_file`, base_url: baseUrl });
    return this.request(api, { params: payload });
  },
  /**
   * 解压缩到某个目录，是对 `extract_add_file` 的封装，推荐使用
   * :param pickcode: 压缩文件的提取码
   * :param files:    待解压缩的文件路径（相对于 ``dirname``），如果以 "/" 结尾，则视为目录
   * :param dirs:     待解压缩的文件路径（相对于 ``dirname``）
   * :param dirname:  压缩包内路径，为空则是压缩包的根目录
   * :param to_pid:   解压到网盘的目录 id
   * :param async_:   是否异步
   * :param request_kwargs: 其它请求参数
   * :return: 接口响应，会返回一个 "extract_id"，需要你去轮询获取进度
   */
  async extractFile(this: P115ClientBase, pickcode: string, files: string[] = [], dirs: string[] = [], dirname = "", to_pid: number | string = 0): Promise<any> {
    const paths: string[] = [...files, ...dirs.map(d => d.endsWith("/") ? d : d + "/")];
    let extractPaths: string[];
    if (paths.length > 0) {
      extractPaths = paths.map(p => dirname ? `${dirname}/${p}`.replace(/\/+/g, "/") : p);
    } else {
      // enumerate all files from the archive
      const resp = await (this as any).extractList(pickcode, dirname);
      extractPaths = (resp?.["data"]?.["list"] ?? []).map((item: any) => item["n"] ?? item["name"] ?? "");
    }
    const data: Record<string, any> = {
      pick_code: pickcode,
      extract_file: "",
      extract_dir: "",
      to_pid,
      paths: "文件",
    };
    for (let i = 0; i < extractPaths.length; i++) {
      data[`extract_file[${i}]`] = extractPaths[i];
    }
    return (this as any).extractAddFile(data);
  },
  /**
   * 解压缩到某个目录，是对 `extract_add_file_app` 的封装，推荐使用
   * :param pickcode: 压缩文件的提取码
   * :param files:    待解压缩的文件路径（相对于 ``dirname``），如果以 "/" 结尾，则视为目录
   * :param dirs:     待解压缩的文件路径（相对于 ``dirname``）
   * :param dirname:  压缩包内路径，为空则是压缩包的根目录
   * :param to_pid:   解压到网盘的目录 id
   * :param async_:   是否异步
   * :param request_kwargs: 其它请求参数
   * :return: 接口响应，会返回一个 "extract_id"，需要你去轮询获取进度
   */
  async extractFileApp(this: P115ClientBase, pickcode: string, files: string[] = [], dirs: string[] = [], dirname = "", to_pid: number | string = 0, app = "android"): Promise<any> {
    const paths: string[] = [...files, ...dirs.map(d => d.endsWith("/") ? d : d + "/")];
    let extractPaths: string[];
    if (paths.length > 0) {
      extractPaths = paths.map(p => dirname ? `${dirname}/${p}`.replace(/\/+/g, "/") : p);
    } else {
      const resp = await (this as any).extractListApp(pickcode, dirname, "", 999, app);
      extractPaths = (resp?.["data"]?.["list"] ?? []).map((item: any) => item["n"] ?? item["name"] ?? "");
    }
    const data: Record<string, any> = {
      pick_code: pickcode,
      extract_file: "",
      extract_dir: "",
      to_pid,
      paths: "文件",
    };
    for (let i = 0; i < extractPaths.length; i++) {
      data[`extract_file[${i}]`] = extractPaths[i];
    }
    return (this as any).extractAddFileApp(data, app);
  },
  /**
   * 获取压缩文件的文件列表（简略信息）
   * GET https://webapi.115.com/files/extract_folders
   * :payload:
   * - pick_code: str 💡 压缩包文件的提取码
   * - full_dir_name: str 💡 多个用逗号 "," 隔开
   * - full_file_name: str = <default> 💡 多个用逗号 "," 隔开
   */
  async extractFolders(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/extract_folders`, base_url: baseUrl });
    return this.request(api, { params: payload });
  },
  /**
   * 获取压缩文件的文件列表（简略信息）
   * GET https://proapi.115.com/android/2.0/ufile/extract_folders
   * :payload:
   * - pick_code: str 💡 压缩包文件的提取码
   * - full_dir_name: str 💡 多个用逗号 "," 隔开
   * - full_file_name: str = <default> 💡 多个用逗号 "," 隔开
   */
  async extractFoldersApp(this: P115ClientBase, payload: Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/ufile/extract_folders`, base_url: baseUrl, app: app });
    return this.request(api, { params: payload });
  },
  /**
   * 获取压缩文件的文件列表是否可批量下载（最高支持1万的文件操作数量）
   * POST https://webapi.115.com/files/extract_folders
   * :payload:
   * - pick_code: str 💡 压缩包文件的提取码
   * - full_dir_name: str 💡 多个用逗号 "," 隔开
   * - full_file_name: str = <default> 💡 多个用逗号 "," 隔开
   */
  async extractFoldersPost(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/extract_folders`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取压缩文件的文件列表是否可批量下载（最高支持1万的文件操作数量）
   * POST https://proapi.115.com/android/2.0/ufile/extract_folders
   * :payload:
   * - pick_code: str 💡 压缩包文件的提取码
   * - full_dir_name: str 💡 多个用逗号 "," 隔开
   * - full_file_name: str = <default> 💡 多个用逗号 "," 隔开
   */
  async extractFoldersPostApp(this: P115ClientBase, payload: Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/ufile/extract_folders`, base_url: baseUrl, app: app });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取压缩文件的文件列表，推荐直接用封装函数 `extract_list`
   * GET https://webapi.115.com/files/extract_info
   * :payload:
   * - pick_code: str
   * - file_name: str = "" 💡 在压缩包中的相对路径
   * - next_marker: str = ""
   * - page_count: int | str = 999 💡 分页大小，介于 1-999
   * - paths: str = "文件" 💡 省略即可
   */
  async extractInfo(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/extract_info`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { pick_code: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取压缩文件的文件列表，推荐直接用封装函数 `extract_list_app`
   * GET https://proapi.115.com/android/2.0/ufile/extract_info
   * :payload:
   * - pick_code: str
   * - file_name: str = "" 💡 在压缩包中的相对路径
   * - next_marker: str = ""
   * - page_count: int | str = 999 💡 分页大小，介于 1-999
   * - paths: str = "文件" 💡 省略即可
   */
  async extractInfoApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/ufile/extract_info`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { pick_code: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取压缩文件的文件列表，此方法是对 `extract_info` 的封装，推荐使用
   * :param pickcode: 压缩文件的提取码
   * :param path: 压缩包内（目录）路径，为空则是压缩包的根目录
   * :param next_marker: 翻页标记，用来获取下一页
   * :param page_count: 这一页有多少条数据，范围在 ``[1, 999]``
   * :param base_url: 接口的基地址
   * :param async_: 是否异步
   * :param request_kwargs: 其它请求参数
   * :return: 接口响应
   */
  async extractList(this: P115ClientBase, pickcode: string, path = "", next_marker = "", page_count = 999, baseUrl = "https://webapi.115.com"): Promise<any> {
    return (this as any).extractInfo({ pick_code: pickcode, file_name: path, next_marker, page_count, paths: "文件" }, baseUrl);
  },
  /**
   * 获取压缩文件的文件列表，此方法是对 `extract_info_app` 的封装，推荐使用
   * :param pickcode: 压缩文件的提取码
   * :param path: 压缩包内（目录）路径，为空则是压缩包的根目录
   * :param next_marker: 翻页标记，用来获取下一页
   * :param page_count: 这一页有多少条数据，范围在 ``[1, 999]``
   * :param base_url: 接口的基地址
   * :param async_: 是否异步
   * :param request_kwargs: 其它请求参数
   * :return: 接口响应
   */
  async extractListApp(this: P115ClientBase, pickcode: string, path = "", next_marker = "", page_count = 999, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    return (this as any).extractInfoApp({ pick_code: pickcode, file_name: path, next_marker, page_count, paths: "文件" }, app, baseUrl);
  },
  /**
   * 获取 解压缩到目录 任务的进度
   * GET https://webapi.115.com/files/add_extract_file
   * :payload:
   * - extract_id: str
   */
  async extractProgress(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/add_extract_file`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { extract_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { extract_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取 解压缩到目录 任务的进度
   * GET https://proapi.115.com/android/2.0/ufile/add_extract_file
   * :payload:
   * - extract_id: str
   */
  async extractProgressApp(this: P115ClientBase, payload: number | string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/ufile/add_extract_file`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { extract_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { extract_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 推送一个解压缩任务给服务器，完成后，就可以查看压缩包的文件列表了
   * .. warning::
   * 只能云解压 20GB 以内文件，不支持云解压分卷压缩包，只支持 .zip、.rar 和 .7z 等
   * POST https://webapi.115.com/files/push_extract
   * :payload:
   * - pick_code: str
   * - secret: str = "" 💡 解压密码
   */
  async extractPush(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/push_extract`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { pick_code: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 推送一个解压缩任务给服务器，完成后，就可以查看压缩包的文件列表了
   * .. warning::
   * 只能云解压 20GB 以内文件，不支持云解压分卷压缩包，只支持 .zip、.rar 和 .7z 等
   * POST https://proapi.115.com/android/2.0/ufile/push_extract
   * :payload:
   * - pick_code: str
   * - secret: str = "" 💡 解压密码
   */
  async extractPushApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/ufile/push_extract`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { pick_code: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 查询解压缩任务的进度
   * GET https://webapi.115.com/files/push_extract
   * :payload:
   * - pick_code: str
   */
  async extractPushProgress(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/files/push_extract`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { pick_code: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 查询解压缩任务的进度
   * GET https://proapi.115.com/android/2.0/ufile/push_extract
   * :payload:
   * - pick_code: str
   */
  async extractPushProgressApp(this: P115ClientBase, payload: string | Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/ufile/push_extract`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { pick_code: payload };
    return this.request(api, { params: payload });
  }
};
