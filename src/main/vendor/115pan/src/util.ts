import type { SharePayload } from "./types.ts";

const URL_PATH_UNSAFE = /[?#]/g;
const CRE_115_CHARREF = /\[\x02([0-9]+)\]/g;
const CRE_SHARE_LINK = /(?:^|(?<=\/))(?<share_code>[a-z0-9]+)(?:-|\?password=|\?)(?<receive_code>[a-z0-9]{4})(?!==)\b/;

export interface CompleteUrlOptions {
  /** request path */
  path?: string;
  /** base URL e.g. https://webapi.115.com */
  base_url?: string;
  /** app device name, prepended to path */
  app?: string;
  /** subdomain of 115.com */
  domain?: string;
  /** whether to put path/domain as query params */
  as_query?: boolean;
  /** additional query params */
  query?: Record<string, string | number | boolean> | [string, string | number | boolean][];
}

/** 构建完整的 115 API URL */
export function completeUrl(opts: CompleteUrlOptions = {}): string {
  let { path = "", base_url = "", app = "", domain = "", as_query = false, query = {} } = opts;

  if (path && !path.startsWith("/")) path = "/" + path;

  if (base_url) {
    if (base_url.endsWith("://115cdn.com") || base_url.endsWith("://115vod.com")) {
      as_query = false;
      if (!domain) domain = "site";
    }
  } else {
    as_query = false;
    if (app || path.startsWith("/open/")) {
      base_url = "https://proapi.115.com";
    } else if (domain) {
      if (domain === "web.api" || domain === "pro.api") {
        base_url = `http://${domain}.115.com`;
      } else {
        base_url = `https://${domain}.115.com`;
      }
    } else {
      base_url = "https://webapi.115.com";
    }
  }

  if (app === "windows" || app === "mac" || app === "linux") app = "os_" + app;

  const APP_SET = new Set([
    "ios", "115ios", "ipad", "115ipad",
    "android", "115android", "qandroid", "qios",
    "wechatmini", "alipaymini", "tv", "apple_tv",
    "os_windows", "os_mac", "os_linux",
  ]);
  if (app && !path.startsWith("/open/")) {
    if (!APP_SET.has(app)) app = "android";
    path = "/" + app + path;
  }

  const queryPairs = Array.isArray(query)
    ? (query as [string, string | number | boolean][])
    : Object.entries(query);

  let url = base_url;
  if (as_query) {
    const q: Record<string, string> = {};
    if (domain) q["domain"] = domain;
    if (path) q["path"] = path;
    for (const [k, v] of queryPairs) q[k] = String(v);
    const qs = new URLSearchParams(q).toString();
    if (qs) url += (url.includes("?") ? "&" : "?") + qs;
  } else {
    if (domain) url += "/" + domain;
    if (path) url += path.replace(URL_PATH_UNSAFE, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    if (queryPairs.length) {
      const qs = new URLSearchParams(queryPairs.map(([k, v]) => [k, String(v)])).toString();
      url += (url.includes("?") ? "&" : "?") + qs;
    }
  }

  return url;
}

/** 从图片缩略图链接提取信息，减少一次 302 访问 */
export function reduceImageUrlLayers(url: string, size: string | number = ""): string {
  const urlp = new URL(url);
  if (urlp.hostname !== "thumb.115.com" && urlp.hostname !== "thumbapi.115.com") return url;
  const parts = urlp.pathname.split("/");
  const last = parts[parts.length - 1] ?? "";
  const underIdx = last.indexOf("_");
  const sha1 = underIdx >= 0 ? last.slice(0, underIdx) : last;
  const size0 = underIdx >= 0 ? last.slice(underIdx + 1) : "0";
  const finalSize = size === "" ? (size0 || "0") : String(size);
  return `https://imgjump.115.com/?sha1=${sha1}&size=${finalSize}&${urlp.search.slice(1)}`;
}

/** 将图片链接调整为最高画质 */
export function maxImageQuality(url: string): string {
  const urlp = new URL(url);
  const params = new URLSearchParams(urlp.search);

  if (params.has("x-oss-process")) {
    params.delete("x-oss-process");
    urlp.search = params.toString();
    return urlp.toString();
  } else if (urlp.hostname === "imgjump.115.com") {
    params.set("size", "0");
    urlp.search = params.toString();
    return urlp.toString();
  } else if (urlp.hostname === "thumb.115.com" || urlp.hostname === "thumbapi.115.com") {
    const parts = urlp.pathname.split("/");
    const last = parts[parts.length - 1] ?? "";
    const sha1 = last.split("_")[0] ?? "";
    params.set("sha1", sha1);
    params.set("size", "0");
    return "https://imgjump.115.com/?" + params.toString();
  } else if (urlp.pathname.endsWith("/imgload")) {
    params.set("i", "1");
    urlp.search = params.toString();
    return urlp.toString();
  }
  return url;
}

/** 从分享链接中提取 share_code 和 receive_code */
export function shareExtractPayload(link: string): SharePayload {
  link = link.replace(/^[/#]+|[/#]+$/g, "");
  if (/^[a-z0-9]+$/i.test(link)) {
    return { share_code: link };
  }
  const m = CRE_SHARE_LINK.exec(link);
  if (m?.groups) {
    return {
      share_code: m.groups["share_code"] ?? "",
      receive_code: m.groups["receive_code"],
    };
  }
  try {
    const urlp = new URL(link);
    const pathParts = urlp.pathname.replace(/\/$/, "").split("/");
    const share_code = pathParts[pathParts.length - 1] ?? "";
    const payload: SharePayload = { share_code };
    const pw = urlp.searchParams.get("password");
    if (pw) payload.receive_code = pw;
    return payload;
  } catch {
    throw new Error(`can't extract share_code from ${link}`);
  }
}

/** 对 115 的字符引用进行解码 */
export function unescape115Charref(s: string): string {
  return s.replace(CRE_115_CHARREF, (_, n) => String.fromCodePoint(parseInt(n)));
}

/** 确定分片上传时的分片大小 */
export function determinePartSize(
  size: number,
  minPartSize: number = 1024 * 1024 * 10,
  maxPartCount: number = 10000,
): number {
  if (size <= minPartSize) return size;
  const n = Math.ceil(size / maxPartCount);
  let partSize = minPartSize;
  while (partSize < n) partSize <<= 1;
  return partSize;
}

/** 尝试把 url 转换为特定 CDN 域名下的链接 */
export function toCdnUrl(url: string, host = "115cdn.com"): string {
  const urlp = new URL(url);
  const originalHost = urlp.hostname;
  if (originalHost === "115.com") {
    urlp.hostname = host;
    urlp.pathname = "/site" + urlp.pathname;
    return urlp.toString();
  }
  if (!originalHost || !originalHost.endsWith(".115.com") || originalHost.split(".").length > 3) {
    return url;
  }
  const prefix = originalHost.split(".")[0];
  if (!prefix || prefix === "proapi") return url;
  urlp.hostname = host;
  urlp.pathname = prefix + urlp.pathname;
  return urlp.toString();
}

export function isValidId(id: number | string): boolean {
  if (typeof id === "number") return id >= 0;
  if (id === "0") return true;
  return id.length > 0 && !/[^0-9]/.test(id) && !id.startsWith("0");
}

export function isValidSha1(sha1: string): boolean {
  return sha1.length === 40 && /^[0-9a-fA-F]+$/.test(sha1);
}

export function isValidName(name: string): boolean {
  return !name.includes(">") && !name.includes("/");
}

export function isValidPickcode(pickcode: string): boolean {
  return /^[a-z0-9]{17}$/i.test(pickcode);
}

export function posixEscapeName(name: string, repl = "|"): string {
  return name.replace(/\//g, repl);
}
