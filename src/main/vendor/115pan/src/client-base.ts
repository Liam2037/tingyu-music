import { P115Cookies, parseCookies, serializeCookies } from "./types.ts";
import type { P115CookiesData } from "./types.ts";
import { checkResponse } from "./errors.ts";
import { ecdhAesEncrypt, ecdhAesDecrypt, DEFAULT_K_EC } from "./cipher.ts";

export interface RequestOptions {
  method?: string;
  /** query params (GET) */
  params?: Record<string, string | number | boolean | null | undefined>;
  /** form data (POST) */
  data?: Record<string, string | number | boolean | null | undefined> | string | FormData | URLSearchParams;
  /** JSON body (POST) */
  json?: unknown;
  /** multipart files */
  files?: Record<string, Blob | File | [Blob | File, string]>;
  /** extra headers */
  headers?: Record<string, string>;
  /** false = return raw bytes, null = return Response, true = auto-detect content type */
  parse?: boolean | null;
  /** follow redirects */
  follow_redirects?: boolean;
  /** custom parse function */
  parseFunc?: (resp: Response, body: Uint8Array) => unknown;
  /**
   * Encrypt the request body with AES-128-CBC (ECDH key) for proapi.115.com endpoints.
   * Automatically decrypts the response. The `data` field must be provided (form-encoded).
   */
  ecdhEncrypt?: boolean;
}

/** build a URL from a base + query params */
function buildUrl(url: string, params?: Record<string, string | number | boolean | null | undefined>): string {
  if (!params) return url;
  const filtered = Object.entries(params).filter(([, v]) => v != null) as [string, string | number | boolean][];
  if (filtered.length === 0) return url;
  const qs = new URLSearchParams(filtered.map(([k, v]) => [k, String(v)])).toString();
  return url + (url.includes("?") ? "&" : "?") + qs;
}

/** 基础客户端，提供 HTTP 请求能力和 Cookie 管理 */
export class ClientBase {
  protected _cookies: P115CookiesData = {};
  protected _cookiesPath?: string;
  protected _headers: Record<string, string> = {
    "accept": "*/*",
    "accept-encoding": "gzip, deflate, br, zstd",
    "connection": "keep-alive",
    "user-agent": "Mozilla/5.0 AppleWebKit/600 Chrome/124.0 115pan-node/1.0",
  };

  /** 获取 P115Cookies 对象 */
  get cookiesStr(): P115Cookies {
    return new P115Cookies(this._cookies);
  }

  /** 获取 UID */
  get userId(): number {
    return this.cookiesStr.user_id;
  }

  /** 获取登录的 ssoent */
  get loginSsoent(): string {
    return this.cookiesStr.login_ssoent;
  }

  /** 更新 cookies */
  setCookies(cookies: string | P115CookiesData): void {
    if (typeof cookies === "string") {
      const parsed = parseCookies(cookies);
      Object.assign(this._cookies, parsed);
    } else {
      Object.assign(this._cookies, cookies);
    }
    if (this._cookiesPath) {
      this._writeCookiesToPath();
    }
  }

  /** 从文件读取 cookies */
  async readCookiesFromPath(cookiesPath?: string): Promise<void> {
    const path = cookiesPath ?? this._cookiesPath;
    if (!path) return;
    this._cookiesPath = path;
    try {
      const content = await Bun.file(path).text();
      if (content.trim()) {
        this.setCookies(content.trim());
      }
    } catch {
      // file might not exist yet
    }
  }

  private _writeCookiesToPath(): void {
    if (!this._cookiesPath) return;
    const str = serializeCookies(this._cookies);
    Bun.write(this._cookiesPath, str).catch(() => {});
  }

  /** 执行 HTTP 请求 */
  async request(url: string, opts: RequestOptions = {}): Promise<unknown> {
    const {
      method = "GET",
      params,
      data,
      json,
      files,
      headers: extraHeaders,
      parse,
      follow_redirects = true,
      parseFunc,
      ecdhEncrypt = false,
    } = opts;

    let finalUrl = buildUrl(url, params);

    const reqHeaders: Record<string, string> = { ...this._headers };

    // Add cookies
    const cookieStr = serializeCookies(this._cookies);
    if (cookieStr) reqHeaders["cookie"] = cookieStr;

    if (extraHeaders) Object.assign(reqHeaders, extraHeaders);

    let body: BodyInit | undefined;

    if (ecdhEncrypt && data !== undefined) {
      // ECDH-AES encrypt the form-encoded request body for proapi.115.com endpoints
      finalUrl = buildUrl(finalUrl, { k_ec: DEFAULT_K_EC });
      let formStr: string;
      if (typeof data === "string") {
        formStr = data;
      } else if (data instanceof URLSearchParams) {
        formStr = data.toString();
      } else if (data instanceof FormData) {
        formStr = new URLSearchParams(data as unknown as Record<string, string>).toString();
      } else {
        const filtered = Object.entries(data).filter(([, v]) => v != null) as [string, string | number | boolean][];
        formStr = new URLSearchParams(filtered.map(([k, v]) => [k, String(v)])).toString();
      }
      body = ecdhAesEncrypt(formStr + "&");
      reqHeaders["content-type"] = "application/x-www-form-urlencoded";
    } else if (json !== undefined) {
      reqHeaders["content-type"] = "application/json";
      body = JSON.stringify(json);
    } else if (files) {
      const fd = new FormData();
      if (data && typeof data === "object" && !(data instanceof FormData) && !(data instanceof URLSearchParams) && !(typeof data === "string")) {
        for (const [k, v] of Object.entries(data)) {
          if (v != null) fd.append(k, String(v));
        }
      }
      for (const [k, v] of Object.entries(files)) {
        if (Array.isArray(v)) {
          fd.append(k, v[0], v[1]);
        } else {
          fd.append(k, v);
        }
      }
      body = fd;
    } else if (data !== undefined) {
      if (typeof data === "string") {
        body = data;
      } else if (data instanceof FormData || data instanceof URLSearchParams) {
        body = data;
      } else {
        const filtered = Object.entries(data).filter(([, v]) => v != null) as [string, string | number | boolean][];
        body = new URLSearchParams(filtered.map(([k, v]) => [k, String(v)])).toString();
        reqHeaders["content-type"] = "application/x-www-form-urlencoded";
      }
    }

    const resp = await fetch(finalUrl, {
      method: method.toUpperCase(),
      headers: reqHeaders,
      body,
      redirect: follow_redirects ? "follow" : "manual",
    });

    // Update cookies from set-cookie headers
    const setCookie = resp.headers.getSetCookie?.() ?? [];
    for (const c of setCookie) {
      const m = /^([^=;]+)=([^;]*)/.exec(c);
      if (m) {
        const [, k, v] = m;
        if (k && (k.trim() === "UID" || k.trim() === "CID" || k.trim() === "SEID" || k.trim() === "KID")) {
          this._cookies[k.trim() as keyof P115CookiesData] = v?.trim();
        }
      }
    }

    if (parse === null) {
      return resp;
    }

    if (parse === false) {
      return new Uint8Array(await resp.arrayBuffer());
    }

    const bodyBytes = new Uint8Array(await resp.arrayBuffer());

    if (parseFunc) {
      return parseFunc(resp, bodyBytes);
    }

    // If ECDH-encrypted request, auto-decrypt the response
    if (ecdhEncrypt) {
      let decrypted: Uint8Array = bodyBytes;
      // Check if the response looks like encrypted data (not starting/ending like JSON)
      const first = bodyBytes[0] ?? 0;
      const last = bodyBytes[bodyBytes.length - 1] ?? 0;
      const isJson = (first === 0x7b && last === 0x7d) || // {}
                     (first === 0x5b && last === 0x5d) || // []
                     (first === 0x22 && last === 0x22);   // ""
      if (!isJson && bodyBytes.length > 0) {
        try {
          decrypted = ecdhAesDecrypt(bodyBytes, true);
        } catch {
          try {
            decrypted = ecdhAesDecrypt(bodyBytes, false);
          } catch {
            // Fall through to original bytes
          }
        }
      }
      const text = new TextDecoder().decode(decrypted);
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    }

    // Default: parse as JSON
    const text = new TextDecoder().decode(bodyBytes);
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
}

export { checkResponse };
