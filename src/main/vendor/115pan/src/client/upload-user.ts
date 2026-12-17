import { completeUrl } from "../util.ts";
import type { ClientBase } from "../client-base.ts";

type P115ClientBase = ClientBase;

export const uploadUserMethods = {

  // ========== Tool API ==========

  /**
   * 删除空目录
   * GET https://115.com/?ct=tool&ac=clear_empty_folder
   */
  async toolClearEmptyFolder(this: P115ClientBase, baseUrl = "https://115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "tool", ac: "clear_empty_folder" } });
    return this.request(api);
  },
  /**
   * 开始一键排重任务
   * POST https://aps.115.com/repeat/repeat.php
   * :payload:
   * - folder_id: int | str 💡 目录 id，对应 parent_id
   */
  async toolRepeat(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://aps.115.com"): Promise<any> {
    const api = completeUrl({ path: `/repeat/repeat.php`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { folder_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { folder_id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 删除重复文件
   * POST https://aps.115.com/repeat/repeat_delete.php
   * :payload:
   * - filter_field: "parents" | "file_name" | "" | "" = <default> 💡 保留条件（1. 用于批量删除）
   * - "file_name": 文件名（按长度）
   * - "parents": 所在目录路径（按长度）
   * - "user_utime": 操作时间
   * - "user_ptime": 创建时间
   * - filter_order: "asc" | "desc" = <default> 💡 排序（2. 用于批量删除）
   * - "asc": 升序，从小到大，取最小
   * - "desc": 降序，从大到小，取最大
   * - batch: 0 | 1 = <default> 💡 是否批量操作（3. 用于批量删除）
   * - sha1s[{sha1}]: int | str = <default> 💡 文件 id，多个用逗号 "," 隔开（1. 用于手动指定删除对象）
   */
  async toolRepeatDelete(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://aps.115.com"): Promise<any> {
    const api = completeUrl({ path: `/repeat/repeat_delete.php`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 删除重复文件进度和统计信息（status 为 False 表示进行中，为 True 表示完成）
   * GET https://aps.115.com/repeat/delete_status.php
   */
  async toolRepeatDeleteStatus(this: P115ClientBase, baseUrl = "https://aps.115.com"): Promise<any> {
    const api = completeUrl({ path: `/repeat/delete_status.php`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 获取重复文件列表
   * GET https://aps.115.com/repeat/repeat_list.php
   * :payload:
   * - s: int = 0 💡 offset，从 0 开始
   * - l: int = 100 💡 limit
   */
  async toolRepeatList(this: P115ClientBase, baseUrl = "https://aps.115.com"): Promise<any> {
    const api = completeUrl({ path: `/repeat/repeat_list.php`, base_url: baseUrl });
    return this.request(api, { params: payload });
  },
  /**
   * 查询一键排重任务进度和统计信息（status 为 False 表示进行中，为 True 表示完成）
   * GET https://aps.115.com/repeat/repeat_status.php
   */
  async toolRepeatStatus(this: P115ClientBase, baseUrl = "https://aps.115.com"): Promise<any> {
    const api = completeUrl({ path: `/repeat/repeat_status.php`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 检验空间
   * GET https://115.com/?ct=tool&ac=space
   * .. hint::
   * 1. 校验空间需全局进行扫描，请谨慎操作;
   * 2. 扫描出无父目录的文件将统一放入到"/修复文件"的目录中;
   * 3. "/修复文件"的目录若超过存放文件数量限制，将创建多个目录存放，避免无法操作。
   * 4. 此接口一天只能使用一次
   */
  async toolSpace(this: P115ClientBase, baseUrl = "https://115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "tool", ac: "space" } });
    return this.request(api);
  },

  // ========== Upload API ==========

  /**
   * 获取和上传有关的信息，其中 "user_id" 和 "userkey" 是至关重要的
   * GET https://proapi.115.com/app/uploadinfo
   */
  async uploadInfo(this: P115ClientBase, baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/app/uploadinfo`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 初始化上传任务，可能秒传
   * POST https://uplb.115.com/4.0/initupload.php
   * .. caution::
   * 这个接口，偶尔会返回 HTTP 401 错误，你只需要再次重试即可
   * :payload:
   * - fileid: str           💡 文件的 sha1
   * - filename: str         💡 文件名
   * - filesize: int         💡 文件大小
   * - target: str = "U_1_0" 💡 保存目标，格式为 f"U_{aid}_{pid}"
   * - sign_key: str = ""    💡 2 次验证的 key
   * - sign_val: str = ""    💡 2 次验证的值
   * - topupload: int | str = "true" 💡 上传调度文件类型调度标记
   * - userid: int | str = <default> 💡 用户 id
   * - userkey: str = <default> 💡 用户的 key
   */
  async uploadInit(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://uplb.115.com"): Promise<any> {
    const api = completeUrl({ path: `/4.0/initupload.php`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取 user_key
   * GET https://proapi.115.com/android/2.0/user/upload_key
   */
  async uploadKey(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/user/upload_key`, base_url: baseUrl, app: app });
    const resp = await this.request(api);
    return resp;
  },
  /**
   * 获取恢复断点续传所需信息
   * POST https://uplb.115.com/3.0/resumeupload.php
   * :payload:
   * - fileid: str   💡 文件的 sha1 值
   * - filesize: int 💡 文件大小，单位是字节
   * - target: str   💡 上传目标，默认为 "U_1_0"，格式为 f"U_{aid}_{pid}"
   * - pickcode: str 💡 提取码
   * - userid: int = <default> 💡 用户 id
   */
  async uploadResume(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://uplb.115.com"): Promise<any> {
    const api = completeUrl({ path: `/3.0/resumeupload.php`, base_url: baseUrl });
    if (typeof payload === "string") payload = { pickcode: payload };
    if (typeof payload !== "object" || payload === null) payload = { pickcode: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 上传一张图片，可用于作为头像（图片时效性很短，请尽快使用）
   * POST https://ictxl.115.com/app/1.1/web/1.2/upload/set_avatar
   * .. attention::
   * 此接口采用 multi-part 上传，其实是可以一次传多个文件的，但我做的封装只允许传一张图片。
   * 一次接口调用的上传流量，算上分片分隔符，大概是不能超过 32 MB，需要进一步测验。
   * :param file: 待上传的文件
   * :param app: 使用此设备的接口
   * :param base_url: 接口的基地址
   * :param async_: 是否异步
   * :param request_kwargs: 其余请求参数
   * :return: 接口响应
   */
  async uploadAvatar(this: P115ClientBase): Promise<any> {
    const api = completeUrl({ path: `/app/1.1/${app}/1.2/upload/set_avatar`, base_url: baseUrl });
    return this.request(api, { method: "POST" });
  },
  /**
   * 上传一张图片，可用于作为证件照
   * POST https://credentials.115.com/api/1.0/web/1.0/credentials/upload_images
   * .. attention::
   * 此接口采用 multi-part 上传，其实是可以一次传多个文件的，但我做的封装只允许传一张图片，最大允许传 10 MB
   * :param file: 待上传的文件
   * :param app: 使用此设备的接口
   * :param base_url: 接口的基地址
   * :param async_: 是否异步
   * :param request_kwargs: 其余请求参数
   * :return: 接口响应
   */
  async uploadImage(this: P115ClientBase): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/credentials/upload_images`, base_url: baseUrl });
    return this.request(api, { method: "POST" });
  },
  /**
   * 网页端的上传图片接口的初始化
   * POST https://uplb.115.com/3.0/imginitupload.php
   * .. caution::
   * 此接口不支持秒传，最大支持上传 50 MB 的文件，上传成功后不占用空间
   * .. caution::
   * 通过扩展名来识别，仅支持以下格式图片(jpg,jpeg,png,gif,svg,webp,heic,bmp,dng)
   * .. note::
   * `target` 随便设置，例如 "U_4_-1"、"U_5_-2"
   * :payload:
   * - filename: str = <default> 💡 文件名，默认为一个新的 uuid4 对象的字符串表示
   * - target: str = "U_4_-1" 💡 上传目标，格式为 f"U_{aid}_{pid}"
   * - filesize: int | str = <default> 💡 图片大小
   * - height: int = <default> 💡 图片高度
   * - width: int = <default>  💡 图片宽度
   */
  async uploadImageInit(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://uplb.115.com"): Promise<any> {
    const api = completeUrl({ path: `/3.0/imginitupload.php`, base_url: baseUrl });
    if (typeof payload === "string") payload = { filename: payload };
    if (typeof payload !== "object" || payload === null) payload = { filename: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 网页端的上传接口的初始化
   * POST https://uplb.115.com/3.0/sampleinitupload.php
   * .. caution::
   * 此接口不支持秒传
   * :payload:
   * - filename: str = <default> 💡 文件名，默认为一个新的 uuid4 对象的字符串表示
   * - target: str = "U_1_0" 💡 上传目标，格式为 f"U_{aid}_{pid}"
   * - path: str = <default> 💡 保存目录，是在 `target` 对应目录下的相对路径，默认为 `target` 所对应目录本身
   * - filesize: int | str = <default> 💡 文件大小
   */
  async uploadSampleInit(this: P115ClientBase, payload: string | Record<string, any>, baseUrl = "https://uplb.115.com"): Promise<any> {
    const api = completeUrl({ path: `/3.0/sampleinitupload.php`, base_url: baseUrl });
    if (typeof payload === "string") payload = { filename: payload };
    if (typeof payload !== "object" || payload === null) payload = { filename: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 网页端的上传图片接口的初始化，不会秒传，此接口是对 `upload_image_init` 的封装
   * .. caution::
   * 通过扩展名来识别，仅支持以下格式图片(jpg,jpeg,png,gif,svg,webp,heic,bmp,dng)
   * :param filename: 文件名，默认为一个新的 uuid4 对象的字符串表示
   * :param pid: 上传文件到此目录的 id 或 pickcode，或者指定的 target（格式为 f"U_{aid}_{pid}"）
   * :param base_url: 接口的基地址
   * :param async_: 是否异步
   * :param request_kwargs: 其它请求参数
   */
  async uploadFileImageInit(this: P115ClientBase, filename?: string, pid: number | string = 0, baseUrl = "https://uplb.115.com"): Promise<any> {
    const name = filename ?? (crypto.randomUUID() + ".jpg");
    let target: string;
    if (typeof pid === "string" && pid.startsWith("U_")) {
      target = pid;
    } else {
      target = `U_1_${pid}`;
    }
    return (this as any).uploadImageInit({ filename: name, target }, baseUrl);
  },
  /**
   * 网页端的上传接口的初始化，不会秒传，此接口是对 `upload_sample_init` 的封装
   * :param filename: 文件名，默认为一个新的 uuid4 对象的字符串表示
   * :param dirname: 保存目录，是在 `pid` 对应目录下的相对路径，默认为 `pid` 所对应目录本身
   * :param pid: 上传文件到此目录的 id 或 pickcode，或者指定的 target（格式为 f"U_{aid}_{pid}"）
   * :param base_url: 接口的基地址
   * :param async_: 是否异步
   * :param request_kwargs: 其它请求参数
   */
  async uploadFileSampleInit(this: P115ClientBase, filename?: string, dirname = "", pid: number | string = 0, baseUrl = "https://uplb.115.com"): Promise<any> {
    const name = filename ?? crypto.randomUUID();
    let target: string;
    if (typeof pid === "string" && pid.startsWith("U_")) {
      target = pid;
    } else {
      target = `U_1_${pid}`;
    }
    const payload: Record<string, any> = { filename: name, target };
    if (dirname) payload["path"] = dirname;
    return (this as any).uploadSampleInit(payload, baseUrl);
  },
  /**
   * 获取阿里云 OSS 的 token（上传凭证）
   * GET https://uplb.115.com/3.0/gettoken.php
   * .. note::
   * 可以作为 ``staticmethod`` 使用
   */
  async uploadGettoken(this: P115ClientBase, baseUrl = "https://uplb.115.com"): Promise<any> {
    const api = completeUrl({ path: `/3.0/gettoken.php`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 获取用于上传的一些 http 接口，此接口具有一定幂等性，请求一次，然后把响应记下来即可
   * GET https://uplb.115.com/3.0/getuploadinfo.php
   * .. note::
   * 可以作为 ``staticmethod`` 使用
   * :response:
   * - endpoint: 此接口用于上传文件到阿里云 OSS
   * - gettokenurl: 上传前需要用此接口获取 token
   */
  async uploadUrl(this: P115ClientBase, baseUrl = "https://uplb.115.com"): Promise<any> {
    const api = completeUrl({ path: `/3.0/getuploadinfo.php`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 初始化上传，可能秒传，此接口是对 `upload_init` 的封装
   * .. note::
   * - 文件大小 和 sha1 是必需的，只有 sha1 是没用的。
   * - 如果文件大于等于 1 MB (1048576 B)，就需要 2 次检验一个范围哈希，就必须提供 `read_range_bytes_or_hash`
   * :param filename: 文件名
   * :param filesize: 文件大小
   * :param filesha1: 文件的 sha1
   * :param read_range_bytes_or_hash: 调用以获取 2 次验证的数据或计算 sha1，接受一个数据范围，格式符合:
   * `HTTP Range Requests <https://developer.mozilla.org/en-US/docs/Web/HTTP/Range_requests>`_，
   * 返回值如果是 str，则视为计算好的 sha1，如果为 Buffer，则视为数据（之后会被计算 sha1）
   * :param pid: 上传文件到此目录的 id，或者指定的 target（格式为 f"U_{aid}_{pid}"，但这里的 `aid` 无论如何取值，都视为 1）
   * :param async_: 是否异步
   * :param request_kwargs: 其余请求参数
   * :return: 接口响应
   */
  async uploadFileInit(this: P115ClientBase, filename: string, filesize: number, filesha1: string, readRangeBytesOrHash?: (range: string) => Promise<string | Uint8Array>, pid: number | string = 0): Promise<any> {
    let target: string;
    if (typeof pid === "string" && pid.startsWith("U_")) {
      target = pid.replace(/^U_\d+_/, "U_1_");
    } else {
      target = `U_1_${pid}`;
    }
    const payload: Record<string, any> = {
      fileid: filesha1.toUpperCase(),
      filename,
      filesize,
      target,
      userid: this.userId,
    };
    let resp = await (this as any).uploadInit(payload);
    if (resp?.["status"] === 7 && readRangeBytesOrHash) {
      // Range hash verification needed
      const signCheck: string = resp?.["sign_check"] ?? "";
      const rawOrHash = await readRangeBytesOrHash(signCheck);
      let signVal: string;
      if (typeof rawOrHash === "string") {
        signVal = rawOrHash.toUpperCase();
      } else {
        // compute SHA1
        const hashBuf = await crypto.subtle.digest("SHA-1", rawOrHash);
        signVal = Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
      }
      payload["sign_key"] = resp?.["sign_key"] ?? "";
      payload["sign_val"] = signVal;
      resp = await (this as any).uploadInit(payload);
    }
    resp.reuse = resp?.["status"] === 2;
    return resp;
  },
  /**
   * 网页端的上传图片接口
   * .. caution::
   * 不支持秒传，但也不必传文件大小和 sha1，最大支持上传 50 MB 的文件
   * :param file: 待上传的文件
   * :param pid: 上传文件到此目录的 id 或 pickcode，或者指定的 target（格式为 f"U_{aid}_{pid}"）
   * :param filename: 文件名，如果为空，则会自动确定
   * :param async_: 是否异步
   * :param request_kwargs: 其余请求参数
   * :return: 接口响应
   */
  async uploadFileImage(this: P115ClientBase, file: Blob | File | string, pid: number | string = 0, filename?: string): Promise<any> {
    let blob: Blob;
    let name = filename;
    if (typeof file === "string") {
      // treat as file path
      blob = Bun.file(file);
      if (!name) name = file.split("/").pop() ?? file;
    } else {
      blob = file;
      if (!name && file instanceof File) name = file.name;
    }
    const initResp = await (this as any).uploadFileImageInit(name, pid);
    if (!initResp?.["host"]) return initResp;
    const host: string = initResp["host"];
    const ossFields: Record<string, string> = { ...initResp };
    delete ossFields["host"];
    const formData = new FormData();
    for (const [k, v] of Object.entries(ossFields)) {
      if (typeof v === "string") formData.append(k, v);
    }
    formData.append("file", blob, name ?? "upload.jpg");
    return this.request(host, { method: "POST", files: formData });
  },
  /**
   * 网页端的上传接口
   * .. caution::
   * 不支持秒传，但也不必传文件大小和 sha1
   * .. note::
   * 只要上传后的 `aid` 或 `area_id` 不为 1，则不占用空间，这是 `upload_file` 所不能的（因为即使指定了 "U_{aid}_{pid}"，也会忽略其中的 `aid`，强行视为 1）
   * .. note::
   * 通过 ``pid``，支持随意指定上传目标。特别是当格式为 f"U_{aid}_{pid}"，允许其中的 ``aid != 1`` 和 ``pid < 0``（可能有特殊指代）。
   * 这里有一些特殊的位置：
   * - ``U_0_{n}``: 等同于 ``pid="U_1_0"``，无论 ``n`` 是什么值
   * - ``U_1_-11``: 上传附件到根目录下的 "记录文件"
   * - ``U_3_-6``: 上传附件到根目录下的 "消息文件"
   * - ``U_3_-15``: 上传封面到临时目录，等同于 ``pid="U_15_0"``
   * - ``U_3_-24``: 上传文件到根目录下的 "手机备份"
   * - ``U_3_{n}``: ``n`` 可取 -1,-2,-3,-4,-5,-8,-9,-10,-12,-13，等同于 ``pid="U_120_0"``
   * - ``U_{a}_{n}``: ``n`` 可取 0 或所有 ``aid=1`` 的文件或目录的 id，则上传目标为 ``aid=a, cid=n``
   * .. caution::
   * 如果最终的 ``aid`` 为 1 或 15，则剩余网盘空间会减掉上传文件的大小。
   * 尽量不要使 ``aid=15``，因为这会导致白白占掉空间，不能删除，也不能正常下载。
   * :param file: 待上传的文件
   * :param pid: 上传文件到此目录的 id 或 pickcode，或者指定的 target（格式为 f"U_{aid}_{pid}"）
   * :param filename: 文件名，如果为空，则会自动确定
   * :param dirname: 保存目录，是在 `pid` 对应目录下的相对路径，默认为 `pid` 所对应目录本身
   * :param async_: 是否异步
   * :param request_kwargs: 其余请求参数
   * :return: 接口响应
   */
  async uploadFileSample(this: P115ClientBase, file: Blob | File | string, pid: number | string = 0, filename?: string, dirname = ""): Promise<any> {
    let blob: Blob;
    let name = filename;
    if (typeof file === "string") {
      blob = Bun.file(file);
      if (!name) name = file.split("/").pop() ?? file;
    } else {
      blob = file;
      if (!name && file instanceof File) name = file.name;
    }
    const initResp = await (this as any).uploadFileSampleInit(name, dirname, pid);
    if (!initResp?.["host"]) return initResp;
    const host: string = initResp["host"];
    const ossFields: Record<string, string | undefined> = { ...initResp };
    delete ossFields["host"];
    const formData = new FormData();
    for (const [k, v] of Object.entries(ossFields)) {
      if (typeof v === "string") formData.append(k, v);
    }
    formData.append("file", blob, name ?? "upload");
    return this.request(host, { method: "POST", files: formData });
  },
  /**
   * 上传文件
   * .. note::
   * 如果提供了 ``callback``，则强制为分块上传。
   * 此时，最好提供一下 ``upload_id``，否则就是从头开始。
   * 此时可以省略 ``pid``、``filename``、``filesha1``、``filesize``、``user_id``、``user_key``、``partsize``
   * .. caution::
   * ``partsize > 0`` 时，不要把 ``partsize`` 设置得太小，起码得 10 MB (10485760) 以上
   * .. note::
   * 这个文件无论把文件传到哪，都会占用空间。这里有一些特殊的位置：
   * - ``U_3_-8``: 此时 ``aid=120``，会平白占用空间，根本不能回收，所以要慎用
   * - ``U_3_-9``: 此时 ``aid=12``，可以通过 ``fs_delete_app`` 删除上传后的文件 id 来释放空间
   * :param file: 待上传的文件
   * :param pid: 上传文件到此目录的 id 或 pickcode，或者指定的 target（格式为 f"U_{aid}_{pid}"，但这里的 `aid` 无论如何取值，都视为 1）
   * :param filename: 文件名，如果为空，则会自动确定
   * :param filesha1: 文件的 sha1，如果为空，则会自动确定
   * :param filesize: 文件大小，如果为 -1，则会自动确定
   * :param partsize: 分块上传的分块大小。如果为 0，则不做分块上传；如果 < 0，则会自动确定
   * :param callback: 回调数据
   * :param upload_id: 上传任务 id
   * :param endpoint: 上传目的网址
   * :param async_: 是否异步
   * :param request_kwargs: 其余请求参数
   * :return: 接口响应
   */
  async uploadFile(this: P115ClientBase): Promise<any> {
    throw new Error("Not implemented");
  },

  // ========== User API ==========

  /**
   * 获取用户的基本信息
   * GET https://qrcodeapi.115.com/app/1.0/web/1.0/user/base_info
   */
  async userBaseInfo(this: P115ClientBase, app = "web", baseUrl = "https://qrcodeapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/app/1.0/${app}/1.0/user/base_info`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 获取用户信息
   * GET https://proapi.115.com/android/user/card
   */
  async userCard(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/user/card`, base_url: baseUrl, app: app });
    return this.request(api);
  },
  /**
   * 获取当前已用空间、可用空间、登录设备等信息
   * GET https://proapi.115.com/android/2.0/user/count_space_nums
   */
  async userCountSpaceNums(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/user/count_space_nums`, base_url: baseUrl, app: app });
    return this.request(api);
  },
  /**
   * 获取表情包
   * GET https://my.115.com/api/face_code.js
   * .. note::
   * 可以作为 ``staticmethod`` 使用
   */
  async userFaceCode(this: P115ClientBase, baseUrl = "https://my.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/face_code.js`, base_url: baseUrl });
  },
  /**
   * 获取截图时嵌入的水印
   * GET https://webapi.115.com/user/fingerprint
   */
  async userFingerprint(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/user/fingerprint`, base_url: baseUrl });
    return this.request(api);
  },
  /**

   */
  async userInfo(this: P115ClientBase, baseUrl = "https://my.115.com"): Promise<any> {
    throw new Error("Not implemented");
  },
  /**
   * 获取用户信息
   * GET https://my.115.com/proapi/3.0/index.php?method=user_info
   * .. note::
   * 可以作为 ``staticmethod`` 使用，但必须指定查询参数 ``uid``
   * :payload:
   * - uid: int | str
   */
  async userInfo(this: P115ClientBase, baseUrl = "https://my.115.com"): Promise<any> {
    const api = completeUrl({ path: `/proapi/3.0/index.php`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { uid: payload };
  },
  /**
   * 更新用户信息
   * POST https://my.115.com/proapi/3.0/index.php?method=set_user
   * :payload:
   * - user_name: str = <default> 💡 网名（1-15 个中英文字符，15天允许修改一次网名）
   * - gender: -1 | 0 | 1 = <default> 💡 性别。-1:未知 0:女 1:男
   * - calendar_type: 0 | 1 = <default> 💡 日历类型。0:公历 1:农历
   * - birthday: str = <default> 💡 生日，格式为 年-月-日（不需要补前 0，初始值为 0-0-0）
   * - height: int = <default> 💡 身高
   * - weight: int = <default> 💡 体重
   * - blood_type: "A" | "B" | "C" | "D" | "O" = <default> 💡 血型。A:A型 B:B型 C:AB型 O:O型 D:其它
   * - is_marry: int = <default> 💡 感情
   * - 0: 保密
   * - 1: 单身
   * - 2: 恋爱中
   * - 3: 已婚
   * - 4: 分居
   * - 5: 离异
   * - 9: 请选择
   * - education: int = <default> 💡 学历
   * - -1: 选择学历
   * -  0: 初中
   * -  1: 高中
   * -  2: 中专
   * -  3: 大专
   * -  4: 本科
   * -  5: 硕士
   * -  6: 博士及以上
   * - job: int = <default> 💡 职业
   * - -1: 选择职业
   * -  1: 计算机/互联网/通信
   * -  2: 生产/工艺/制造
   * -  3: 医疗/护理/制药
   * -  4: 金融/银行/投资/保险
   * -  5: 商业/服务业/个体经营
   * -  6: 文化/广告/传媒
   * -  7: 娱乐/艺术/表演
   * -  8: 律师/法务
   * -  9: 教育/培训
   * - 10: 公务员/行政/事业单位
   * - 11: 模特
   * - 12: 空姐
   * - 13: 学生
   * - 14: 其他职业
   * - salary: str = <default> 💡 收入
   * - ""
   * - "2千-3千"
   * - "3千-4.5千"
   * - "4.5千-6千"
   * - "7千-8千"
   * - "8千-1万"
   * - "1万以下"
   * - "1万-2万"
   * - "2万-3万"
   * - "3万-4万"
   * - "4万-5万"
   * - "5万以上"
   * - location_birth: int = <default> 💡 家乡。填 115 给出的地区编码，初始值为 0
   * - location: int = <default> 💡 现居地。填 115 给出的地区编码，初始值为 0
   * - location_link: int = <default> 💡 快递地址。填 115 给出的地区编码，初始值为 0
   * - address: str = <default> 💡 输入详细街道地址
   * - wechat: str = <default> 💡 微信
   * - weibo: str = <default> 💡 微博
   * - alipay: str = <default> 💡 支付宝
   * - pub_mobile: str = <default> 💡 电话
   * - pub_email: str = <default> 💡 邮箱
   * - homepage: str = <default> 💡 个人网站
   * - like_celeb: str = <default> 💡 最喜欢的名人
   * - like_music: str = <default> 💡 最喜欢的音乐
   * - like_animal: str = <default> 💡 最喜欢的动物
   * - like_book: str = <default> 💡 最喜欢的书籍
   * - like_video: str = <default> 💡 最喜欢的视频
   * - interest: str = <default> 💡 兴趣爱好
   */
  async userInfoSet(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://my.115.com"): Promise<any> {
    const api = completeUrl({ path: `/proapi/3.0/index.php`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 用户兴趣列表
   * GET https://my.115.com/proapi/3.0/index.php?method=get_interests_list
   */
  async userInterestsList(this: P115ClientBase, baseUrl = "https://my.115.com"): Promise<any> {
    const api = completeUrl({ path: `/proapi/3.0/index.php`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 获取此用户信息
   * GET https://my.115.com/?ct=ajax&ac=
   */
  async userMy(this: P115ClientBase, baseUrl = "https://my.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "ajax", ac: "nav" } });
    return this.request(api);
  },
  /**
   * 获取此用户信息（更全）
   * GET https://my.115.com/?ct=ajax&ac=get_user_aq
   */
  async userMyInfo(this: P115ClientBase, baseUrl = "https://my.115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "ajax", ac: "get_user_aq" } });
    return this.request(api);
  },
  /**
   * 剩余的签到积分
   * GET https://points.115.com/api/1.0/web/1.0/user/balance
   */
  async userPointsBalance(this: P115ClientBase, app = "web", baseUrl = "https://points.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/user/balance`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 获取签到信息
   * GET https://proapi.115.com/android/2.0/user/points_sign
   */
  async userPointsSign(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/user/points_sign`, base_url: baseUrl, app: app });
    return this.request(api);
  },
  /**
   * 每日签到（注意：不要用 web，即浏览器，的 cookies，会失败）
   * POST https://proapi.115.com/android/2.0/user/points_sign
   */
  async userPointsSignPost(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/user/points_sign`, base_url: baseUrl, app: app });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 签到记录
   * GET https://points.115.com/api/1.0/web/1.0/user/transaction
   * payload:
   * - start: int = 0
   * - limit: int = 32
   * - month: str = <default> 💡 月份，格式为 YYYYMM
   */
  async userPointsTransaction(this: P115ClientBase, app = "web", baseUrl = "https://points.115.com"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/user/transaction`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { start: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 用户隐私设置
   * GET https://my.115.com/proapi/3.0/index.php?method=get_public
   */
  async userPublic(this: P115ClientBase, baseUrl = "https://my.115.com"): Promise<any> {
    const api = completeUrl({ path: `/proapi/3.0/index.php`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 设置用户隐私
   * POST https://my.115.com/proapi/3.0/index.php?method=set_public
   * :payload:
   * - column: str 💡 隐私项
   * - open: 0 | 1 = 1 💡 是否公开可见
   */
  async userPublicSet(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://my.115.com"): Promise<any> {
    const api = completeUrl({ path: `/proapi/3.0/index.php`, base_url: baseUrl });
    if (typeof payload === "string") payload = { column: payload };
    if (typeof payload !== "object" || payload === null) payload = { column: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取安全密钥对应的 token，可以提供给某些接口，作为通过安全密钥验证的凭证
   * POST https://passportapi.115.com/app/1.0/android/1.0/user/security_key_check
   * :payload:
   * - passwd: int | str = "000000" 💡 安全密钥，值为实际安全密钥的 md5 哈希值
   */
  async userSecurityKeyCheck(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://passportapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/app/1.0/${app}/1.0/user/security_key_check`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { passwd: payload };
    if (typeof payload !== "object" || payload === null) payload = { passwd: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取此账户的设置
   * GET https://115.com/?ac=setting&even=saveedit&is_wl_tpl=1
   */
  async userSetting(this: P115ClientBase, baseUrl = "https://115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ac: "setting", even: "saveedit", is_wl_tpl: 1 } });
    return this.request(api);
  },
  /**
   * 获取此账户的设置
   * GET https://115.com/?ct=user_setting&ac=get
   */
  async userSetting2(this: P115ClientBase, baseUrl = "https://115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "user_setting", ac: "get" } });
    return this.request(api);
  },
  /**
   * 修改此账户的网页版设置（提示：较为复杂，自己抓包研究）
   * POST https://115.com/?ac=setting&even=saveedit&is_wl_tpl=1
   */
  async userSettingSet(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://115.com"): Promise<any> {
    const api = completeUrl({ base_url: baseUrl, query: { ct: "setting", even: "saveedit", is_wl_tpl: 1 } });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取此账户的 app 版设置（提示：较为复杂，自己抓包研究）
   * GET https://webapi.115.com/user/setting
   */
  async userSettingWeb(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/user/setting`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 获取（并可修改）此账户的网页版设置（提示：较为复杂，自己抓包研究）
   * POST https://webapi.115.com/user/setting
   */
  async userSettingWebSet(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/user/setting`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取此账户的 app 版设置（提示：较为复杂，自己抓包研究）
   * GET https://proapi.115.com/android/1.0/user/setting
   */
  async userSettingApp(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/1.0/user/setting`, base_url: baseUrl, app: app });
    return this.request(api);
  },
  /**
   * 获取（并可修改）此账户的网页版设置（提示：较为复杂，自己抓包研究）
   * POST https://proapi.115.com/android/1.0/user/setting
   */
  async userSettingAppSet(this: P115ClientBase, payload: Record<string, any>, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/1.0/user/setting`, base_url: baseUrl, app: app });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 个性签名
   * GET https://q.115.com/home/setting/sign
   */
  async userSign(this: P115ClientBase, baseUrl = "https://q.115.com"): Promise<any> {
    const api = completeUrl({ path: `/home/setting/sign`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 修改个性签名
   * POST https://q.115.com/ajax_users/save_sign
   * :payload:
   * - content: str 💡 个性签名，支持 HTML
   */
  async userSignSet(this: P115ClientBase, payload: Record<string, any>, baseUrl = "https://q.115.com"): Promise<any> {
    const api = completeUrl({ path: `/ajax_users/save_sign`, base_url: baseUrl });
    if (typeof payload === "string") payload = { content: payload };
    if (typeof payload !== "object" || payload === null) payload = { content: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取使用空间的统计数据（较为简略，如需更详细，请用 ``P115Client.fs_index_info()``）
   * GET https://proapi.115.com/android/user/space_info
   */
  async userSpaceInfo(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/user/space_info`, base_url: baseUrl, app: app });
    return this.request(api);
  },
  /**
   * 获取青少年（未成年）模式状态
   * GET https://passportapi.115.com/app/1.0/web/1.0/user/teen_mode_state
   */
  async userTeenModeState(this: P115ClientBase, app = "web", baseUrl = "https://passportapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/app/1.0/${app}/1.0/user/teen_mode_state`, base_url: baseUrl });
    return this.request(api);
  },
  /**
   * 开关青少年（未成年）模式状态
   * POST https://passportapi.115.com/app/1.0/android/1.0/user/teen_mode_set_state
   * :payload:
   * - state: 0 | 1 💡 是否开启
   * - passwd: str = "0000" 💡 密码（4 位数字），需要经过 md5 签名处理，`md5(f"{passwd}{user_id}62454aa2c6fd4".encode("ascii")).hexdigest()`
   */
  async userTeenModeStateSet(this: P115ClientBase, app = "web", baseUrl = "https://passportapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/app/1.0/${app}/1.0/user/teen_mode_set_state`, base_url: baseUrl });
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 获取用户积分、余额等信息
   * GET https://proapi.115.com/android/vip/check_spw
   */
  async userVipCheckSpw(this: P115ClientBase, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/vip/check_spw`, base_url: baseUrl, app: app });
    return this.request(api);
  },
  /**
   * 获取 vip 的某些限制
   * GET https://webapi.115.com/user/vip_limit
   * :payload:
   * - feature: int = 2
   */
  async userVipLimit(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/user/vip_limit`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { feature: payload };
    return this.request(api, { params: payload });
  },

  // ========== User Share API ==========

  /**
   * 获取共享动态列表
   * GET https://webapi.115.com/usershare/action
   * :payload:
   * - share_id: int | str
   * - offset: int = 0
   * - limit: int = 32
   */
  async usershareAction(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/usershare/action`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { share_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 获取共享链接
   * POST https://webapi.115.com/usershare/invite
   * :payload:
   * - share_id: int | str
   */
  async usershareInvite(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/usershare/invite`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { share_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { share_id: payload };
    return this.request(api, { method: "POST", data: payload });
  },
  /**
   * 共享列表
   * GET https://webapi.115.com/usershare/list
   * :payload:
   * - offset: int = 0
   * - limit: int = 1150
   * - type: "all" | "others" | "mine" = "all" 💡 类型：all:全部共享 others:他人共享 mine:我共享的
   */
  async usershareList(this: P115ClientBase, payload: number | string | Record<string, any> = 0, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/usershare/list`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 共享列表
   * GET https://proapi.115.com/android/2.0/usershare/list
   * :payload:
   * - offset: int = 0
   * - limit: int = 1150
   * - type: "all" | "others" | "mine" = "all" 💡 类型：all:全部共享 others:他人共享 mine:我共享的
   */
  async usershareListApp(this: P115ClientBase, payload: number | string | Record<string, any> = 0, app = "android", baseUrl = "https://proapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/2.0/usershare/list`, base_url: baseUrl, app: app });
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    if (typeof payload !== "object" || payload === null) payload = { offset: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 某共享的成员信息
   * GET https://webapi.115.com/usershare/member
   * :payload:
   * - share_id: int | str
   * - action: "member_list" | "member_info" | "noticeset" = "member_list"
   * - notice_set: 0 | 1 = <default> 💡 action 为 "noticeset" 时可以设置
   */
  async usershareMember(this: P115ClientBase, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/usershare/member`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { share_id: payload };
    return this.request(api, { params: payload });
  },
  /**
   * 设置共享
   * POST https://webapi.115.com/usershare/share
   * :payload:
   * - file_id: int | str     💡 文件或目录的 id
   * - share_opt: 1 | 2 = 1   💡 1: 设置 2: 取消
   * - ignore_warn: 0 | 1 = 0
   * - safe_pwd: str = ""
   */
  async usershareShare(this: P115ClientBase, payload: number | string | Record<string, any>, baseUrl = "https://webapi.115.com"): Promise<any> {
    const api = completeUrl({ path: `/usershare/share`, base_url: baseUrl });
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    if (typeof payload !== "object" || payload === null) payload = { file_id: payload };
    return this.request(api, { method: "POST", data: payload });
  },

  // ========== Extension API ==========

  /**

   */
  async getFs(this: P115ClientBase): Promise<any> {
    throw new Error("Not implemented");
  }
};
