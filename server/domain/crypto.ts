import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * 本地凭证保险库（AES-256-GCM）
 * - 解密密钥优先取环境变量 WORKBENCH_VAULT_KEY；否则在用户主目录独立权限文件（0600）生成并持久化，不与数据库放在同目录
 * - SMTP 密码绝不以明文落库、绝不返回给前端、绝不写入日志
 */
export class SecretVault {
  private readonly key: Buffer;

  constructor(customKeyDir?: string) {
    const envKey = process.env.WORKBENCH_VAULT_KEY;
    if (envKey && envKey.trim().length >= 16) {
      this.key = crypto.createHash('sha256').update(envKey.trim()).digest();
      return;
    }

    const keyDir = customKeyDir ?? path.join(os.homedir(), '.cn-game-ip-workbench');
    fs.mkdirSync(keyDir, { recursive: true, mode: 0o700 });
    const keyFile = path.join(keyDir, 'vault.key');

    if (fs.existsSync(keyFile)) {
      const hex = fs.readFileSync(keyFile, 'utf8').trim();
      this.key = Buffer.from(hex, 'hex');
    } else {
      this.key = crypto.randomBytes(32);
      fs.writeFileSync(keyFile, this.key.toString('hex'), { mode: 0o600 });
    }
  }

  public encrypt(plaintext: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  public decrypt(ciphertext: string): string {
    if (!ciphertext.startsWith('v1:')) {
      throw new Error('Invalid encrypted vault format');
    }
    const [, ivHex, tagHex, dataHex] = ciphertext.split(':');
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }
}
