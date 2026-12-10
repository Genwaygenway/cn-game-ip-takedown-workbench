import fs from 'node:fs';
import path from 'node:path';
import { sha256Buffer } from '../domain/hash.js';

export class BlobStore {
  public readonly blobsDir: string;

  constructor(dataDir: string) {
    this.blobsDir = path.join(dataDir, 'blobs');
    fs.mkdirSync(this.blobsDir, { recursive: true });
  }

  private assertValidSha(sha: string): void {
    if (!/^[a-f0-9]{64}$/.test(sha)) {
      throw new Error('Invalid SHA-256 hash');
    }
  }

  public blobPath(sha256: string): string {
    this.assertValidSha(sha256);
    const dir = path.join(this.blobsDir, sha256.slice(0, 2));
    return path.join(dir, sha256);
  }

  public put(buffer: Buffer): { sha256: string; sizeBytes: number } {
    const sha256 = sha256Buffer(buffer);
    const fullPath = this.blobPath(sha256);
    if (!fs.existsSync(fullPath)) {
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      const tmp = `${fullPath}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, buffer);
      fs.renameSync(tmp, fullPath);
    }
    return { sha256, sizeBytes: buffer.length };
  }

  public get(sha256: string): Buffer {
    const fullPath = this.blobPath(sha256);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Evidence blob missing: ${sha256}`);
    }
    return fs.readFileSync(fullPath);
  }

  public exists(sha256: string): boolean {
    if (!/^[a-f0-9]{64}$/.test(sha256)) return false;
    return fs.existsSync(this.blobPath(sha256));
  }

  public verify(sha256: string): boolean {
    if (!this.exists(sha256)) return false;
    const actual = sha256Buffer(this.get(sha256));
    return actual === sha256;
  }

  public listAllHashes(): string[] {
    const hashes: string[] = [];
    if (!fs.existsSync(this.blobsDir)) return hashes;
    for (const sub of fs.readdirSync(this.blobsDir)) {
      const subPath = path.join(this.blobsDir, sub);
      if (!fs.statSync(subPath).isDirectory()) continue;
      for (const file of fs.readdirSync(subPath)) {
        if (/^[a-f0-9]{64}$/.test(file)) {
          hashes.push(file);
        }
      }
    }
    return hashes.sort();
  }
}

export function sanitizeFilename(name: string): string {
  const base = path.basename(name).replace(/[\r\n\0/\\:*?"<>|]/g, '_').trim();
  return base || 'attachment.bin';
}
