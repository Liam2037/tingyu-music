import { completeUrl } from "../util.ts";
import type { ClientBase } from "../client-base.ts";

type P115ClientBase = ClientBase;

const QRCODE_BASE = "https://qrcodeapi.115.com";

export const qrcodeLoginMethods = {

  /**
   * 获取登录二维码 token
   * GET https://qrcodeapi.115.com/api/1.0/{app}/1.0/token/
   */
  async loginQrcodeToken(this: P115ClientBase, app = "web"): Promise<any> {
    const api = completeUrl({ path: `/api/1.0/${app}/1.0/token/`, base_url: QRCODE_BASE });
    return this.request(api);
  },

  /**
   * 轮询二维码扫描状态
   * GET https://qrcodeapi.115.com/get/status/
   *
   * Status codes:
   *  0 = waiting
   *  1 = scanned
   *  2 = signed in (done)
   * -1 = expired
   * -2 = canceled
   */
  async loginQrcodeScanStatus(
    this: P115ClientBase,
    payload: { uid: string; time: number; sign: string },
  ): Promise<any> {
    const api = completeUrl({ path: `/get/status/`, base_url: QRCODE_BASE });
    return this.request(api, { params: payload });
  },

  /**
   * 获取扫码登录结果（含 cookies）
   * POST https://qrcodeapi.115.com/app/1.0/{app}/1.0/login/qrcode/
   */
  async loginQrcodeScanResult(
    this: P115ClientBase,
    uid: string,
    app = "web",
  ): Promise<any> {
    const api = completeUrl({ path: `/app/1.0/${app}/1.0/login/qrcode/`, base_url: QRCODE_BASE });
    return this.request(api, { method: "POST", data: { account: uid } });
  },

  /**
   * 扫码登录完整流程
   *
   * 1. 获取二维码 token
   * 2. 显示二维码（ASCII art 或 URL）
   * 3. 轮询扫描状态
   * 4. 获取并保存 cookies
   *
   * @param app - 登录目标 app（web/android/ios/...）
   * @param onQrcode - 回调，传入二维码 URL，由调用方决定如何展示
   * @param onStatus - 扫码状态回调（可选），参数为 status code
   */
  async loginWithQrcode(
    this: P115ClientBase,
    app = "web",
    onQrcode?: (url: string, uid: string) => void | Promise<void>,
    onStatus?: (status: number) => void,
  ): Promise<void> {
    // 1. 获取 token
    const tokenResp = await (this as any).loginQrcodeToken(app);
    if (tokenResp.state !== 1) {
      throw new Error(`Failed to get QR token: ${JSON.stringify(tokenResp)}`);
    }

    const tokenData = tokenResp.data as {
      uid: string;
      time: number;
      sign: string;
      qrcode?: string;
    };
    const { uid, time, sign } = tokenData;
    const qrcodeUrl = tokenData.qrcode || `https://115.com/scan/dg-${uid}`;

    // 2. 展示二维码
    if (onQrcode) {
      await onQrcode(qrcodeUrl, uid);
    }

    // 3. 轮询状态
    while (true) {
      await new Promise((r) => setTimeout(r, 1500));

      let resp: any;
      try {
        resp = await (this as any).loginQrcodeScanStatus({ uid, time, sign });
      } catch {
        continue;
      }

      const status = resp?.data?.status as number | undefined;
      if (onStatus && status !== undefined) onStatus(status);

      switch (status) {
        case 0: break; // waiting
        case 1: break; // scanned, wait for confirm
        case 2: {
          // 4. 登录成功，获取 cookies
          const result = await (this as any).loginQrcodeScanResult(uid, app);
          if (!result?.data?.cookie) {
            throw new Error(`Login failed: ${JSON.stringify(result)}`);
          }
          const ck = result.data.cookie as Record<string, string>;
          const cookieStr = Object.entries(ck)
            .map(([k, v]) => `${k}=${v}`)
            .join("; ");
          (this as any).setCookies(cookieStr);
          return;
        }
        case -1:
          throw new Error("QR code expired, please try again");
        case -2:
          throw new Error("QR code login was canceled");
        default:
          throw new Error(`QR code login aborted: status=${status}`);
      }
    }
  },
};
