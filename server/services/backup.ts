import fs from 'node:fs';
import path from 'node:path';
import type { SqliteAdapter } from '../db/database.js';
import { sha256Buffer } from '../domain/hash.js';
import type { BlobStore } from './blobs.js';

export interface BackupManifest {
  version: string;
  createdAt: string;
  dbFilename: string;
  dbSha256: string;
  dbSizeBytes: number;
  blobs: Array<{ sha256: string; sizeBytes: number }>;
}

/**
 * 一致性备份：使用 SQLite VACUUM INTO 生成含 WAL 合并后的一致性数据库文件 + 全量内容寻址证据文件 + SHA-256 校验清单
 */
export function createFullBackup(
  db: SqliteAdapter,
  blobs: BlobStore,
  backupDir: string
): { backupDir: string; manifest: BackupManifest } {
  fs.mkdirSync(backupDir, { recursive: true });
  const dbFilename = 'workbench.sqlite';
  const dbBackupPath = path.join(backupDir, dbFilename);
  db.vacuumInto(dbBackupPath);

  const dbBuf = fs.readFileSync(dbBackupPath);
  const dbSha256 = sha256Buffer(dbBuf);

  const hashes = blobs.listAllHashes();
  const blobEntries: Array<{ sha256: string; sizeBytes: number }> = [];
  const targetBlobsDir = path.join(backupDir, 'blobs');

  for (const hash of hashes) {
    const buf = blobs.get(hash);
    const actual = sha256Buffer(buf);
    if (actual !== hash) {
      throw new Error(`Blob integrity mismatch during backup: ${hash}`);
    }
    const dest = path.join(targetBlobsDir, hash.slice(0, 2), hash);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    blobEntries.push({ sha256: hash, sizeBytes: buf.length });
  }

  const manifest: BackupManifest = {
    version: '1.0',
    createdAt: new Date().toISOString(),
    dbFilename,
    dbSha256,
    dbSizeBytes: dbBuf.length,
    blobs: blobEntries,
  };

  fs.writeFileSync(path.join(backupDir, 'backup-manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  return { backupDir, manifest };
}

/**
 * 验证备份完整性并恢复到目标数据目录（验证 SQLite 哈希 + 全部证据 Blob 哈希）
 */
export function verifyAndRestoreBackup(
  backupDir: string,
  targetDataDir: string
): { verifiedBlobs: number; dbSha256: string; targetDbPath: string } {
  const manifestPath = path.join(backupDir, 'backup-manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error('backup-manifest.json not found in backup directory');
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as BackupManifest;
  const srcDbPath = path.join(backupDir, manifest.dbFilename);
  if (!fs.existsSync(srcDbPath)) {
    throw new Error('Database file missing in backup');
  }
  const dbBuf = fs.readFileSync(srcDbPath);
  const actualDbSha = sha256Buffer(dbBuf);
  if (actualDbSha !== manifest.dbSha256) {
    throw new Error('Backup database SHA-256 verification failed');
  }

  fs.mkdirSync(targetDataDir, { recursive: true });
  const targetDbPath = path.join(targetDataDir, 'workbench.sqlite');
  fs.writeFileSync(targetDbPath, dbBuf);
  // 清理旧 WAL/SHM 防止与恢复后的库冲突
  for (const suffix of ['-wal', '-shm']) {
    const stale = `${targetDbPath}${suffix}`;
    if (fs.existsSync(stale)) fs.rmSync(stale, { force: true });
  }

  let verifiedBlobs = 0;
  for (const item of manifest.blobs) {
    const srcBlob = path.join(backupDir, 'blobs', item.sha256.slice(0, 2), item.sha256);
    if (!fs.existsSync(srcBlob)) {
      throw new Error(`Backup blob missing: ${item.sha256}`);
    }
    const buf = fs.readFileSync(srcBlob);
    if (sha256Buffer(buf) !== item.sha256) {
      throw new Error(`Backup blob SHA-256 mismatch: ${item.sha256}`);
    }
    const destBlob = path.join(targetDataDir, 'blobs', item.sha256.slice(0, 2), item.sha256);
    fs.mkdirSync(path.dirname(destBlob), { recursive: true });
    fs.writeFileSync(destBlob, buf);
    verifiedBlobs += 1;
  }

  return { verifiedBlobs, dbSha256: actualDbSha, targetDbPath };
}
