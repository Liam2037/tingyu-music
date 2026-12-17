/** 115 客户端基础异常类 */
export class P115Error extends Error {
  constructor(message?: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "P115Error";
  }
}

/** 115 操作系统风格异常基类 */
export class P115OSError extends P115Error {
  errno?: number;
  readonly data?: unknown;

  constructor(message?: string | Record<string, unknown>, options?: ErrorOptions) {
    if (typeof message === "object") {
      super(JSON.stringify(message), options);
      this.data = message;
    } else {
      super(message, options);
    }
    this.name = "P115OSError";
  }
}

/** 当登录状态无效时抛出 */
export class P115AuthenticationError extends P115OSError {
  constructor(message?: string | Record<string, unknown>, options?: ErrorOptions) {
    super(message, options);
    this.name = "P115AuthenticationError";
  }
}

/** 当操作繁忙时抛出 */
export class P115BusyOSError extends P115OSError {
  constructor(message?: string | Record<string, unknown>, options?: ErrorOptions) {
    super(message, options);
    this.name = "P115BusyOSError";
  }
}

/** 当响应数据解析失败时抛出 */
export class P115DataError extends P115OSError {
  constructor(message?: string | Record<string, unknown>, options?: ErrorOptions) {
    super(message, options);
    this.name = "P115DataError";
  }
}

/** 当接口使用方法错误时抛出 */
export class P115OperationalError extends P115OSError {
  constructor(message?: string | Record<string, unknown>, options?: ErrorOptions) {
    super(message, options);
    this.name = "P115OperationalError";
  }
}

/** 当不可访问时抛出（文件被和谐） */
export class P115AccessError extends P115OperationalError {
  constructor(message?: string | Record<string, unknown>, options?: ErrorOptions) {
    super(message, options);
    this.name = "P115AccessError";
  }
}

/** 文件过大 */
export class P115FileTooBig extends P115OperationalError {
  constructor(message?: string | Record<string, unknown>, options?: ErrorOptions) {
    super(message, options);
    this.name = "P115FileTooBig";
  }
}

/** 超出允许数量范围 */
export class P115ExceededError extends P115OperationalError {
  constructor(message?: string | Record<string, unknown>, options?: ErrorOptions) {
    super(message, options);
    this.name = "P115ExceededError";
  }
}

/** 参数错误 */
export class P115InvalidArgumentError extends P115OperationalError {
  constructor(message?: string | Record<string, unknown>, options?: ErrorOptions) {
    super(message, options);
    this.name = "P115InvalidArgumentError";
  }
}

/** 空间不足 */
export class P115NoSpaceError extends P115OperationalError {
  constructor(message?: string | Record<string, unknown>, options?: ErrorOptions) {
    super(message, options);
    this.name = "P115NoSpaceError";
  }
}

/** 当调用不存在的接口或接口不支持此操作时抛出 */
export class P115NotSupportedError extends P115OperationalError {
  constructor(message?: string | Record<string, unknown>, options?: ErrorOptions) {
    super(message, options);
    this.name = "P115NotSupportedError";
  }
}

/** 当登录失败时抛出 */
export class P115LoginError extends P115AuthenticationError {
  constructor(message?: string | Record<string, unknown>, options?: ErrorOptions) {
    super(message, options);
    this.name = "P115LoginError";
  }
}

/** errno 到异常类的映射 */
export const ERRNO_TO_ERROR: Record<number, new (...args: any[]) => P115OSError> = {
  1: P115OperationalError,   // EPERM
  13: P115AccessError,       // EACCES
  22: P115InvalidArgumentError, // EINVAL
  27: P115FileTooBig,        // EFBIG
  28: P115NoSpaceError,      // ENOSPC
  34: P115ExceededError,     // ERANGE
  16: P115BusyOSError,       // EBUSY
  61: P115DataError,         // ENODATA
};

/**
 * 检查 115 API 响应并在失败时抛出异常
 */
export function checkResponse(resp: Record<string, unknown>): Record<string, unknown> {
  if (!resp.state) {
    const errno = typeof resp.errno === "number" ? resp.errno : 0;
    const msg = (resp.error ?? resp.message ?? resp.msg ?? JSON.stringify(resp)) as string;
    const ErrorClass = ERRNO_TO_ERROR[errno] ?? P115OSError;
    const err = new ErrorClass(msg);
    err.errno = errno;
    (err as any).response = resp;
    throw err;
  }
  return resp;
}
