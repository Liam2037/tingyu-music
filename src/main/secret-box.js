'use strict';

/**
 * Small wrapper around Electron safeStorage-like objects. Values are stored with
 * an explicit version so future formats can be migrated. If OS encryption is not
 * available (some development/test sessions), secrets are still confined to the
 * app's private data folder but only obfuscated with base64.
 */
class SecretBox {
  constructor(safeStorage) {
    this.safeStorage = safeStorage || null;
  }

  available() {
    try {
      return Boolean(this.safeStorage && this.safeStorage.isEncryptionAvailable());
    } catch {
      return false;
    }
  }

  seal(value) {
    if (value == null || value === '') return null;
    const text = String(value);
    try {
      if (this.available()) {
        return { v: 1, enc: true, data: this.safeStorage.encryptString(text).toString('base64') };
      }
    } catch {
      // Fall through to local obfuscation.
    }
    return { v: 1, enc: false, data: Buffer.from(text, 'utf8').toString('base64') };
  }

  open(box) {
    if (!box || typeof box !== 'object' || !box.data) return '';
    try {
      if (box.enc) {
        if (!this.available()) return '';
        return this.safeStorage.decryptString(Buffer.from(box.data, 'base64'));
      }
      return Buffer.from(box.data, 'base64').toString('utf8');
    } catch {
      return '';
    }
  }
}

module.exports = { SecretBox };
