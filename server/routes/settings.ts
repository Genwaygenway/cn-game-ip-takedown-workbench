import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import { logAudit } from '../domain/hash.js';
import { createFullBackup } from '../services/backup.js';
import { verifySmtpConnection } from '../services/email.js';

const smtpSchema = z.object({
  host: z.string().min(1),
  port: z.number().int().min(1).max(65535),
  secure: z.boolean(),
  user: z.string().min(1),
  pass: z.string().optional(), // 留空则沿用已加密密码
  fromName: z.string().default(''),
  fromEmail: z.string().email(),
  replyTo: z.string().optional(),
});

const sendPolicySchema = z.object({
  maxBatchSize: z.number().int().min(1).max(50),
  delaySecondsBetweenEmails: z.number().int().min(5).max(600),
  maxEncodedEmailMb: z.number().int().min(5).max(50),
  testWhitelistEmails: z.array(z.string().email()),
});

export function registerSettingsRoutes(app: FastifyInstance, ctx: AppContext): void {
  // 返回脱敏后的设置（绝不返回 SMTP 密码明文或密文！）
  app.get('/api/settings', async () => {
    const smtpRow = ctx.db.get<{ value_json: string }>("SELECT value_json FROM app_settings WHERE key = 'smtp_config'");
    const policyRow = ctx.db.get<{ value_json: string }>("SELECT value_json FROM app_settings WHERE key = 'send_policy'");

    let smtp = null;
    if (smtpRow) {
      const parsed = JSON.parse(smtpRow.value_json);
      smtp = {
        host: parsed.host,
        port: parsed.port,
        secure: parsed.secure,
        user: parsed.user,
        hasPassword: Boolean(parsed.encryptedPass),
        fromName: parsed.fromName,
        fromEmail: parsed.fromEmail,
        replyTo: parsed.replyTo ?? '',
      };
    }

    const sendPolicy = policyRow
      ? JSON.parse(policyRow.value_json)
      : { maxBatchSize: 10, delaySecondsBetweenEmails: 60, maxEncodedEmailMb: 18, testWhitelistEmails: [] };

    const backupsDir = path.join(ctx.dataDir, 'backups');
    const backups = fs.existsSync(backupsDir)
      ? fs
          .readdirSync(backupsDir)
          .filter((name) => fs.existsSync(path.join(backupsDir, name, 'backup-manifest.json')))
          .sort()
          .reverse()
          .map((name) => {
            const manifest = JSON.parse(fs.readFileSync(path.join(backupsDir, name, 'backup-manifest.json'), 'utf8'));
            return { name, path: path.join(backupsDir, name), ...manifest };
          })
      : [];

    return { smtp, sendPolicy, backups };
  });

  app.put('/api/settings/smtp', async (req, reply) => {
    const parsed = smtpSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'SMTP 配置格式错误', details: parsed.error.flatten() });
    const d = parsed.data;

    const prevRow = ctx.db.get<{ value_json: string }>("SELECT value_json FROM app_settings WHERE key = 'smtp_config'");
    const prev = prevRow ? JSON.parse(prevRow.value_json) : null;

    let encryptedPass = prev?.encryptedPass ?? '';
    if (d.pass && d.pass.trim()) {
      encryptedPass = ctx.vault.encrypt(d.pass.trim());
    }
    if (!encryptedPass) {
      return reply.code(400).send({ error: '首次配置 SMTP 必须填写授权码/密码' });
    }

    const now = new Date().toISOString();
    ctx.db.run(
      `INSERT INTO app_settings (key, value_json, updated_at) VALUES ('smtp_config', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
      JSON.stringify({
        host: d.host,
        port: d.port,
        secure: d.secure,
        user: d.user,
        encryptedPass,
        fromName: d.fromName,
        fromEmail: d.fromEmail,
        replyTo: d.replyTo ?? '',
      }),
      now
    );

    logAudit(ctx.db, {
      action: 'UPDATE_SMTP_CONFIG',
      entityType: 'settings',
      entityId: 'smtp_config',
      summary: `更新加密 SMTP 配置：${d.host}:${d.port}（发件人 ${d.fromEmail}，密码已 AES-256-GCM 加密）`,
    });

    return { ok: true };
  });

  app.post('/api/settings/smtp/verify', async (_req, reply) => {
    const row = ctx.db.get<{ value_json: string }>("SELECT value_json FROM app_settings WHERE key = 'smtp_config'");
    if (!row) return reply.code(400).send({ error: '尚未保存 SMTP 配置' });
    const parsed = JSON.parse(row.value_json);
    const result = await verifySmtpConnection({
      host: parsed.host,
      port: parsed.port,
      secure: parsed.secure,
      user: parsed.user,
      pass: ctx.vault.decrypt(parsed.encryptedPass),
      fromName: parsed.fromName,
      fromEmail: parsed.fromEmail,
      replyTo: parsed.replyTo,
    });
    return result;
  });

  app.put('/api/settings/send-policy', async (req, reply) => {
    const parsed = sendPolicySchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: '发送保护策略参数错误', details: parsed.error.flatten() });
    const now = new Date().toISOString();
    ctx.db.run(
      `INSERT INTO app_settings (key, value_json, updated_at) VALUES ('send_policy', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
      JSON.stringify(parsed.data),
      now
    );
    logAudit(ctx.db, {
      action: 'UPDATE_SEND_POLICY',
      entityType: 'settings',
      entityId: 'send_policy',
      summary: `更新发送限流与测试白名单（白名单 ${parsed.data.testWhitelistEmails.length} 个）`,
    });
    return { ok: true };
  });

  app.post('/api/settings/backup', async () => {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupDir = path.join(ctx.dataDir, 'backups', `backup-${stamp}`);
    const result = createFullBackup(ctx.db, ctx.blobs, backupDir);
    logAudit(ctx.db, {
      action: 'CREATE_BACKUP',
      entityType: 'backup',
      entityId: stamp,
      summary: `创建一致性全量备份（数据库 + ${result.manifest.blobs.length} 份证据文件）`,
      payloadHash: result.manifest.dbSha256,
    });
    return { ok: true, ...result };
  });

  app.get('/api/audit', async () => {
    return ctx.db.all('SELECT * FROM audit_events ORDER BY id DESC LIMIT 100');
  });
}
