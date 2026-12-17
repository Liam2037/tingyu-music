/**
 * Cipher utilities for 115 API encrypted endpoints.
 *
 * Two encryption schemes are used:
 * 1. **ECDH-AES**: Used for proapi.115.com endpoints that accept encrypted form bodies.
 *    The request body is AES-128-CBC encrypted with a fixed key derived from ECDH.
 *    The k_ec token is appended as a query parameter.
 * 2. **RSA**: Used for download_url_app (chrome endpoint).
 *    The JSON payload is RSA-encrypted and sent as a form field `data`.
 *    The encrypted response `data` field is RSA-decrypted.
 *
 * Reference: https://github.com/ChenyangGao/p115client (p115cipher package)
 */

import { createCipheriv, createDecipheriv } from "node:crypto";
import lz4 from "lz4js";

// ────────────────────────────────────────────────────────────────
// ECDH-AES constants (fixed key/IV derived from server public key)
// ────────────────────────────────────────────────────────────────

const AES_KEY = Buffer.from([
  0xfb, 0x1a, 0x19, 0xd6, 0x52, 0xf5, 0xaa, 0xf7,
  0xbc, 0x65, 0x1d, 0x0f, 0x69, 0xbf, 0x42, 0x2f,
]);
const AES_IV = Buffer.from([
  0x69, 0xbf, 0x42, 0x2f, 0x49, 0x96, 0x05, 0x50,
  0xa0, 0xad, 0x44, 0xec, 0x34, 0x46, 0xcb, 0x4c,
]);

const CRC_SALT = Buffer.from("^j>WD3Kr?J2gLFjD4W2y@", "ascii");

const CRC32_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c;
  }
  return t;
})();

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = (CRC32_TABLE[(crc ^ (data[i] ?? 0)) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Encrypt data with AES-128-CBC for proapi.115.com request bodies.
 * Pads to 16-byte boundary (no padding added when already aligned).
 */
export function ecdhAesEncrypt(data: string | Uint8Array): Buffer {
  const buf = typeof data === "string" ? Buffer.from(data, "utf-8") : Buffer.from(data);
  const padSize = (-buf.length) & 15;
  const padded = padSize > 0
    ? Buffer.concat([buf, Buffer.alloc(padSize, padSize)])
    : buf;
  const cipher = createCipheriv("aes-128-cbc", AES_KEY, AES_IV);
  cipher.setAutoPadding(false);
  return Buffer.concat([cipher.update(padded), cipher.final()]);
}

/**
 * Decrypt AES-128-CBC encrypted response from proapi.115.com.
 * Optionally LZ4-decompresses (the server may use LZ4 block format).
 */
export function ecdhAesDecrypt(cipherData: Uint8Array, decompress = false): Buffer {
  const truncated = Buffer.from(cipherData.buffer, cipherData.byteOffset, cipherData.length & ~15);
  const decipher = createDecipheriv("aes-128-cbc", AES_KEY, AES_IV);
  decipher.setAutoPadding(false);
  const decrypted = Buffer.concat([decipher.update(truncated), decipher.final()]);

  if (decompress) {
    // LZ4 block format: first 2 bytes = little-endian compressed size
    const size = (decrypted[0] ?? 0) | ((decrypted[1] ?? 0) << 8);
    const compressed = decrypted.slice(2, 2 + size);
    const dst = Buffer.alloc(0x2000);
    const n = lz4.decompressBlock(compressed, dst, 0, compressed.length, 0) as number;
    return dst.slice(0, n);
  }

  const padding = decrypted[decrypted.length - 1] ?? 0;
  return decrypted.slice(0, decrypted.length - padding);
}

/**
 * Generate the k_ec token for proapi.115.com requests.
 * Timestamp=0 produces the static default token (same as Python's `_default_k_ec`).
 */
export function ecdhEncodeToken(timestamp = 0): string {
  const token = Buffer.alloc(48);
  Buffer.from([
    0x1d, 0x03, 0x0e, 0x80, 0xa1, 0x78, 0xdc, 0xee,
    0xce, 0xcd, 0xa3, 0x77, 0xde, 0x12, 0x8d, 0x00,
    0x73, 0x00, 0x00, 0x00,
  ]).copy(token, 0);
  token.writeUInt32LE(timestamp >>> 0, 20);
  Buffer.from([
    0x8e, 0xd9, 0xdd, 0xcf, 0x55, 0xae, 0x61, 0xed,
    0x46, 0xea, 0x12, 0x1a, 0x1c, 0xfc, 0x81, 0x00,
    0x01, 0x00, 0x00, 0x00,
  ]).copy(token, 24);
  const forCrc = Buffer.concat([CRC_SALT, token.slice(0, 44)]);
  token.writeUInt32LE(crc32(forCrc), 44);
  return token.toString("base64");
}

/** Static k_ec token (timestamp=0), matches Python client's `_default_k_ec` */
export const DEFAULT_K_EC = ecdhEncodeToken(0);

// ────────────────────────────────────────────────────────────────
// RSA constants (custom 1024-bit RSA for download URL encryption)
// ────────────────────────────────────────────────────────────────

const G_KTS = Buffer.from([
  0xf0, 0xe5, 0x69, 0xae, 0xbf, 0xdc, 0xbf, 0x8a, 0x1a, 0x45, 0xe8, 0xbe, 0x7d, 0xa6, 0x73, 0xb8,
  0xde, 0x8f, 0xe7, 0xc4, 0x45, 0xda, 0x86, 0xc4, 0x9b, 0x64, 0x8b, 0x14, 0x6a, 0xb4, 0xf1, 0xaa,
  0x38, 0x01, 0x35, 0x9e, 0x26, 0x69, 0x2c, 0x86, 0x00, 0x6b, 0x4f, 0xa5, 0x36, 0x34, 0x62, 0xa6,
  0x2a, 0x96, 0x68, 0x18, 0xf2, 0x4a, 0xfd, 0xbd, 0x6b, 0x97, 0x8f, 0x4d, 0x8f, 0x89, 0x13, 0xb7,
  0x6c, 0x8e, 0x93, 0xed, 0x0e, 0x0d, 0x48, 0x3e, 0xd7, 0x2f, 0x88, 0xd8, 0xfe, 0xfe, 0x7e, 0x86,
  0x50, 0x95, 0x4f, 0xd1, 0xeb, 0x83, 0x26, 0x34, 0xdb, 0x66, 0x7b, 0x9c, 0x7e, 0x9d, 0x7a, 0x81,
  0x32, 0xea, 0xb6, 0x33, 0xde, 0x3a, 0xa9, 0x59, 0x34, 0x66, 0x3b, 0xaa, 0xba, 0x81, 0x60, 0x48,
  0xb9, 0xd5, 0x81, 0x9c, 0xf8, 0x6c, 0x84, 0x77, 0xff, 0x54, 0x78, 0x26, 0x5f, 0xbe, 0xe8, 0x1e,
  0x36, 0x9f, 0x34, 0x80, 0x5c, 0x45, 0x2c, 0x9b, 0x76, 0xd5, 0x1b, 0x8f, 0xcc, 0xc3, 0xb8, 0xf5,
]);

// Fixed XOR key for encryption (derived from rsa_gen_key(zeros, 4))
const RSA_KEY = Buffer.from([0x8d, 0xa5, 0xa5, 0x8d]);
// Fixed XOR key for the G_key_l mixing step in encryption
const G_KEY_L = Buffer.from([0x78, 0x06, 0xad, 0x4c, 0x33, 0x86, 0x5d, 0x18, 0x4c, 0x01, 0x3f, 0x46]);
const RSA_RAND_KEY = Buffer.alloc(16, 0);

const RSA_N = BigInt("0x8686980c0f5a24c4b9d43020cd2c22703ff3f450756529058b1cf88f09b8602136477198a6e2683149659bd122c33592fdb5ad47944ad1ea4d36c6b172aad6338c3bb6ac6227502d010993ac967d1aef00f0c8e038de2e4d3bc2ec368af2e9f10a6f1eda4f7262f136420c07c331b871bf139f74f3010e3c4fe57df3afb71683");
const RSA_E = 0x10001n;

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n;
  base = base % mod;
  while (exp > 0n) {
    if (exp & 1n) result = result * base % mod;
    base = base * base % mod;
    exp >>= 1n;
  }
  return result;
}

function bufToBigInt(buf: Buffer): bigint {
  let n = 0n;
  for (let i = 0; i < buf.length; i++) n = (n << 8n) | BigInt(buf[i] ?? 0);
  return n;
}

function bigIntToBuf(n: bigint, size: number): Buffer {
  const buf = Buffer.alloc(size, 0);
  for (let i = size - 1; i >= 0 && n > 0n; i--) {
    buf[i] = Number(n & 0xffn);
    n >>= 8n;
  }
  return buf;
}

/**
 * XOR function matching Python p115cipher's `xor()`.
 * The first (src.length % 4) bytes of src are XOR'd with the first bytes of key,
 * then the remaining bytes are processed in key.length-byte chunks.
 */
function xorBuf(src: Buffer, key: Buffer): Buffer {
  const parts: Buffer[] = [];
  let offset = 0;
  const r = src.length & 3; // src.length % 4
  if (r !== 0) {
    const chunk = Buffer.allocUnsafe(r);
    for (let i = 0; i < r; i++) chunk[i] = (src[i] ?? 0) ^ (key[i] ?? 0);
    parts.push(chunk);
    offset = r;
  }
  const kl = key.length;
  while (offset < src.length) {
    const end = Math.min(offset + kl, src.length);
    const len = end - offset;
    const chunk = Buffer.allocUnsafe(len);
    for (let i = 0; i < len; i++) chunk[i] = (src[offset + i] ?? 0) ^ (key[i] ?? 0);
    parts.push(chunk);
    offset = end;
  }
  return Buffer.concat(parts);
}

/** Derive a key from randkey using G_KTS, matching Python's `rsa_gen_key()` */
function rsaGenKey(randKey: Buffer, skLen: number): Buffer {
  const key = Buffer.allocUnsafe(skLen);
  let length = skLen * (skLen - 1);
  let index = 0;
  for (let i = 0; i < skLen; i++) {
    const x = ((randKey[i] ?? 0) + (G_KTS[index] ?? 0)) & 0xff;
    key[i] = (G_KTS[length] ?? 0) ^ x;
    length -= skLen;
    index += skLen;
  }
  return key;
}

/** Custom PKCS1 v1.5 padding for RSA encryption (matches Python's `pad_pkcs1_v1_5`) */
function padPkcs1v15(message: Buffer): bigint {
  // Format: \x00 + \x02*(126-len) + \x00 + message = 128 bytes total
  const padded = Buffer.alloc(128, 0x02);
  padded[0] = 0x00;
  padded[127 - message.length] = 0x00;
  message.copy(padded, 128 - message.length);
  return bufToBigInt(padded);
}

function rsaEncryptBlock(data: Buffer): Buffer {
  const blocks: Buffer[] = [];
  for (let offset = 0; offset < data.length; offset += 117) {
    const block = data.subarray(offset, offset + 117);
    const padded = padPkcs1v15(block as Buffer);
    blocks.push(bigIntToBuf(modPow(padded, RSA_E, RSA_N), 128));
  }
  return Buffer.concat(blocks);
}

function rsaDecryptBlock(cipherData: Buffer): Buffer {
  const parts: Buffer[] = [];
  for (let offset = 0; offset < cipherData.length; offset += 128) {
    const block = cipherData.subarray(offset, offset + 128);
    const p = modPow(bufToBigInt(block as Buffer), RSA_E, RSA_N);
    // Convert to minimum bytes (no leading zeros) then find first 0x00 and take rest
    const bitLen = p === 0n ? 1 : p.toString(2).length;
    const numBytes = (bitLen + 7) >> 3;
    const bytes = bigIntToBuf(p, numBytes);
    const zeroIdx = bytes.indexOf(0x00);
    if (zeroIdx >= 0) parts.push(bytes.subarray(zeroIdx + 1));
  }
  return Buffer.concat(parts);
}

/**
 * RSA-encrypt a JSON payload for the chrome download URL endpoint.
 * Returns base64-encoded ciphertext suitable for the `data` form field.
 */
export function rsaEncrypt(data: Buffer | string): string {
  const buf = typeof data === "string" ? Buffer.from(data, "utf-8") : data;
  const step1 = xorBuf(buf, RSA_KEY);
  const step2 = Buffer.from(step1).reverse();
  const step3 = Buffer.concat([RSA_RAND_KEY, xorBuf(step2, G_KEY_L)]);
  return rsaEncryptBlock(step3).toString("base64");
}

/**
 * RSA-decrypt the `data` field from the chrome download URL response.
 * Returns the decrypted Buffer (JSON bytes).
 */
export function rsaDecrypt(cipherBase64: string): Buffer {
  const raw = Buffer.from(cipherBase64, "base64");
  const data = rsaDecryptBlock(raw);
  const randkey = data.subarray(0, 16) as Buffer;
  const keyL = rsaGenKey(randkey, 12);
  const tmp = Buffer.from(xorBuf(data.subarray(16) as Buffer, keyL)).reverse();
  return xorBuf(tmp, RSA_KEY);
}

