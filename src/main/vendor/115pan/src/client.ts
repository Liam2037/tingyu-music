import { ClientBase } from "./client-base.ts";
import { P115Cookies } from "./types.ts";
import type { P115CookiesData } from "./types.ts";
import { completeUrl } from "./util.ts";
import { checkResponse } from "./errors.ts";

import { activityAppCaptchaDiaryMethods } from "./client/act-app-captcha-diary.ts";
import { downloadExtractMethods } from "./client/download-extract.ts";
import { fs1Methods } from "./client/fs1.ts";
import { fs2Methods } from "./client/fs2.ts";
import { loginMultimediaNotesMethods } from "./client/login-multimedia-note.ts";
import { offlineShareMethods } from "./client/offline-share.ts";
import { uploadUserMethods } from "./client/upload-user.ts";
import { qrcodeLoginMethods } from "./client/qrcode-login.ts";

export interface P115ClientOptions {
  /** Path to cookies file - reads on init, writes on update */
  cookiesPath?: string;
  /** Whether to auto-relogin on 405 HTTP response */
  checkForRelogin?: boolean;
}

/**
 * 115 网盘客户端
 *
 * 使用 cookies 进行身份验证（web/app 接口）。
 *
 * ```typescript
 * // 从字符串创建
 * const client = new P115Client("UID=...; CID=...; SEID=...");
 *
 * // 从 cookies 文件创建
 * const client = await P115Client.fromPath("~/115-cookies.txt");
 *
 * // 列出文件
 * const files = await client.fsFiles({ cid: 0 });
 * ```
 */
export class P115Client extends ClientBase {
  checkForRelogin: boolean;

  constructor(
    cookies?: string | P115CookiesData,
    opts: P115ClientOptions = {},
  ) {
    super();
    this.checkForRelogin = opts.checkForRelogin ?? false;
    if (opts.cookiesPath) {
      this._cookiesPath = opts.cookiesPath;
    }
    if (cookies) {
      this.setCookies(cookies);
    }
  }

  /** Create client from cookies file path */
  static async fromPath(
    path: string,
    opts: P115ClientOptions = {},
  ): Promise<P115Client> {
    const client = new P115Client(undefined, { ...opts, cookiesPath: path });
    await client.readCookiesFromPath(path);
    return client;
  }
}

// Apply all method groups as mixins to P115Client prototype
function applyMixin(target: object, methods: Record<string, unknown>) {
  for (const [key, value] of Object.entries(methods)) {
    Object.defineProperty(target, key, {
      value,
      writable: true,
      configurable: true,
      enumerable: false,
    });
  }
}

applyMixin(P115Client.prototype, activityAppCaptchaDiaryMethods);
applyMixin(P115Client.prototype, downloadExtractMethods);
applyMixin(P115Client.prototype, fs1Methods);
applyMixin(P115Client.prototype, fs2Methods);
applyMixin(P115Client.prototype, loginMultimediaNotesMethods);
applyMixin(P115Client.prototype, offlineShareMethods);
applyMixin(P115Client.prototype, uploadUserMethods);
applyMixin(P115Client.prototype, qrcodeLoginMethods);

// Re-export helpers for convenience
export { completeUrl, checkResponse };
export { P115Cookies };
export type { P115CookiesData };


