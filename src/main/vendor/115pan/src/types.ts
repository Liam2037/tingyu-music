import { SSOENT_TO_APP } from "./const.ts";

/** 目录节点，保存 name 和 parent_id */
export interface DirNode {
  name: string;
  parent_id: number;
}

/** 115 cookies 结构 */
export interface P115CookiesData {
  UID?: string;
  CID?: string;
  KID?: string;
  SEID?: string;
  [key: string]: string | undefined;
}

/** 解析后的 UID 字段信息 */
export interface P115UIDInfo {
  raw: string;
  user_id: number;
  login_ssoent: string;
  login_timestamp: number;
}

const UID_RE = /^(?<user_id>[1-9][0-9]*)_(?<login_ssoent>[A-Z][1-9][0-9]*)_(?<login_timestamp>[1-9][0-9]{9,})$/;
const CID_RE = /^[0-9a-f]{32}$/;
const SEID_RE = /^[0-9a-f]{120}$/;

/** 解析 UID 字段 */
export function parseUID(uid: string): P115UIDInfo {
  const m = UID_RE.exec(uid);
  if (m?.groups) {
    return {
      raw: uid,
      user_id: parseInt(m.groups["user_id"] ?? "0"),
      login_ssoent: m.groups["login_ssoent"] ?? "",
      login_timestamp: parseInt(m.groups["login_timestamp"] ?? "0"),
    };
  }
  return { raw: uid, user_id: 0, login_ssoent: "", login_timestamp: 0 };
}

/** 解析 cookies 字符串为键值对 */
export function parseCookies(cookies: string): P115CookiesData {
  const result: P115CookiesData = {};
  for (const part of cookies.split(";")) {
    const [k, ...vs] = part.trim().split("=");
    if (k) result[k.trim()] = vs.join("=").trim();
  }
  return result;
}

/** 将 cookies 对象序列化为字符串 */
export function serializeCookies(cookies: P115CookiesData): string {
  return Object.entries(cookies)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

/** P115Cookies 类，封装 115 的 cookies */
export class P115Cookies {
  readonly raw: string;
  readonly mapping: P115CookiesData;

  constructor(cookies: string | P115CookiesData) {
    if (typeof cookies === "string") {
      this.raw = cookies;
      this.mapping = parseCookies(cookies);
    } else {
      this.mapping = cookies;
      this.raw = serializeCookies(cookies);
    }
  }

  get uid(): P115UIDInfo {
    return parseUID(this.mapping.UID ?? "");
  }

  get cid(): string {
    return this.mapping.CID ?? "";
  }

  get kid(): string {
    return this.mapping.KID ?? "";
  }

  get seid(): string {
    return this.mapping.SEID ?? "";
  }

  get user_id(): number {
    return this.uid.user_id;
  }

  get login_ssoent(): string {
    return this.uid.login_ssoent;
  }

  get login_app(): string | undefined {
    return SSOENT_TO_APP[this.login_ssoent];
  }

  get login_timestamp(): number {
    return this.uid.login_timestamp;
  }

  get login_date(): Date {
    return new Date(this.login_timestamp * 1000);
  }

  get time_elapsed_ms(): number {
    return Date.now() - this.login_timestamp * 1000;
  }

  get is_well_formed(): boolean {
    return (
      UID_RE.test(this.mapping.UID ?? "") &&
      CID_RE.test(this.cid) &&
      SEID_RE.test(this.seid)
    );
  }

  toString(): string {
    let s = `UID=${this.mapping.UID ?? ""}; CID=${this.cid}; SEID=${this.seid}`;
    if (this.kid) s += `; KID=${this.kid}`;
    return s;
  }

  static fromDict(dict: P115CookiesData): P115Cookies {
    return new P115Cookies(dict);
  }
}

/** 下载链接的封装 */
export class P115URL {
  readonly url: string;
  readonly data: Record<string, unknown>;

  constructor(url: string, data: Record<string, unknown> = {}) {
    this.url = url;
    this.data = data;
  }

  geturl(): string {
    return this.url;
  }

  toString(): string {
    return this.url;
  }

  get(key: string): unknown {
    return this.data[key];
  }
}

/** 分享链接信息 */
export interface SharePayload {
  share_code: string;
  receive_code?: string | null;
}
