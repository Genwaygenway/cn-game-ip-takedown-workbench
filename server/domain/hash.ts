import crypto from 'node:crypto';
import type { SqliteAdapter } from '../db/database.js';

export function sha256Buffer(buf: Buffer | string): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(canonicalJson).join(',') + ']';
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(obj[k])).join(',') + '}';
}

export function computePayloadHash(payload: {
  routeId: string;
  toEmail: string;
  ccEmails: string[];
  subject: string;
  bodyText: string;
  targets: Array<{ id: string; raw_url: string; platform_identifier: string; target_name: string }>;
  attachments: Array<{ id: string; sha256: string; original_filename: string }>;
}): string {
  return sha256Buffer(canonicalJson(payload));
}

export function shortId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

export function formatShanghaiDateCn(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '';
  const m = parts.find((p) => p.type === 'month')?.value ?? '';
  const d = parts.find((p) => p.type === 'day')?.value ?? '';
  return `${y}年${m}月${d}日`;
}

export function logAudit(
  db: SqliteAdapter,
  entry: {
    actor?: string;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    payloadHash?: string;
  }
): void {
  db.run(
    `INSERT INTO audit_events (actor, action, entity_type, entity_id, summary, payload_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    entry.actor ?? 'local-user',
    entry.action,
    entry.entityType,
    entry.entityId,
    entry.summary,
    entry.payloadHash ?? '',
    new Date().toISOString()
  );
}
