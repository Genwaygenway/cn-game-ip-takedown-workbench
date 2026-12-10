import nodemailer, { type Transporter } from 'nodemailer';
import type Mail from 'nodemailer/lib/mailer/index.js';
import { sha256Buffer } from '../domain/hash.js';
import { sanitizeFilename } from './blobs.js';

export interface SmtpConfigDecrypted {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromEmail: string;
  replyTo?: string;
}

export interface EmailAttachmentPayload {
  filename: string;
  content: Buffer;
  contentType?: string;
}

export interface ComposedMailInput {
  from: string;
  to: string;
  cc?: string[];
  bcc?: string[];
  replyTo?: string;
  subject: string;
  text: string;
  attachments: EmailAttachmentPayload[];
  complaintNo: string;
  snapshotVersion: number;
}

function stripHeaderInjection(str: string): string {
  return str.replace(/[\r\n\0]+/g, ' ').trim();
}

/**
 * 使用 Nodemailer streamTransport 本地构建完整 RFC-5322 .eml（零网络请求）
 * - 精准测量编码后总字节数（含 Base64 膨胀）
 * - 可选剥离 Bcc 头避免外部发送泄密
 */
export async function composeEmlBuffer(
  input: ComposedMailInput,
  options?: { stripBccHeader?: boolean }
): Promise<{ buffer: Buffer; sizeBytes: number; sha256: string; messageId: string }> {
  const transporter = nodemailer.createTransport({
    streamTransport: true,
    newline: 'windows',
    buffer: true,
  });

  const mailOptions: Mail.Options = {
    from: stripHeaderInjection(input.from),
    to: stripHeaderInjection(input.to),
    cc: (input.cc ?? []).map(stripHeaderInjection).filter(Boolean),
    bcc: options?.stripBccHeader ? undefined : (input.bcc ?? []).map(stripHeaderInjection).filter(Boolean),
    replyTo: input.replyTo ? stripHeaderInjection(input.replyTo) : undefined,
    subject: stripHeaderInjection(input.subject),
    text: input.text,
    headers: {
      'X-Game-IP-Complaint-No': stripHeaderInjection(input.complaintNo),
      'X-Game-IP-Snapshot-Version': String(input.snapshotVersion),
    },
    attachments: input.attachments.map((att) => ({
      filename: sanitizeFilename(att.filename),
      content: att.content,
      contentType: att.contentType,
    })),
  };

  const info = await transporter.sendMail(mailOptions);
  const buffer = Buffer.isBuffer(info.message) ? info.message : Buffer.from(String(info.message));
  return {
    buffer,
    sizeBytes: buffer.length,
    sha256: sha256Buffer(buffer),
    messageId: info.messageId || '',
  };
}

export function createSmtpTransporter(cfg: SmtpConfigDecrypted): Transporter {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
}

export async function verifySmtpConnection(cfg: SmtpConfigDecrypted): Promise<{ ok: boolean; message: string }> {
  const transporter = createSmtpTransporter(cfg);
  try {
    await transporter.verify();
    return {
      ok: true,
      message: 'SMTP 服务器连接与登录认证成功（注意：连接测试不代表目标平台已收信或受理）',
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    };
  } finally {
    transporter.close();
  }
}

export interface SendMailResult {
  status: 'SUCCEEDED' | 'FAILED' | 'UNCERTAIN';
  effectiveTo: string;
  effectiveCc: string[];
  messageId: string;
  smtpResponse: string;
  errorMessage: string;
  emlSha256: string;
}

/**
 * 强安全测试发信：强制将全部 To / CC / BCC 与 SMTP 信封收件人替换为测试白名单，绝不触达任何真实平台收件人！
 */
export async function sendTestWhitelistedEmail(
  cfg: SmtpConfigDecrypted,
  input: ComposedMailInput,
  whitelistEmails: string[],
  injectedTransporter?: Transporter
): Promise<SendMailResult> {
  const cleanWhitelist = whitelistEmails.map(stripHeaderInjection).filter(Boolean);
  if (cleanWhitelist.length === 0) {
    throw new Error('未配置测试发信允许名单（testWhitelistEmails），已拦截测试发信。');
  }

  const rewrittenTo = cleanWhitelist[0];
  const rewrittenCc = cleanWhitelist.slice(1);
  const rewrittenSubject = `[测试发信-已拦截真实收件人] ${stripHeaderInjection(input.subject)}`;
  const banner = [
    '============================================================',
    '【测试发信安全隔离声明】',
    `原计划 To：${input.to}`,
    `原计划 CC：${(input.cc ?? []).join(', ') || '无'}`,
    `原计划 BCC：${(input.bcc ?? []).join(', ') || '无'}`,
    `本次测试实际投递地址（白名单强制替换）：${cleanWhitelist.join(', ')}`,
    '============================================================',
    '',
  ].join('\n');

  const safeInput: ComposedMailInput = {
    ...input,
    to: rewrittenTo,
    cc: rewrittenCc,
    bcc: [], // 强制清空 BCC
    subject: rewrittenSubject,
    text: banner + input.text,
  };

  return executeSmtpSend(cfg, safeInput, injectedTransporter);
}

/**
 * 执行正式 SMTP 投递：严格区分明确拒绝（FAILED）与连接中途中断/超时（UNCERTAIN，禁止盲目重发）
 */
export async function executeSmtpSend(
  cfg: SmtpConfigDecrypted,
  input: ComposedMailInput,
  injectedTransporter?: Transporter
): Promise<SendMailResult> {
  const fromAddress = cfg.fromName ? `"${stripHeaderInjection(cfg.fromName)}" <${stripHeaderInjection(cfg.fromEmail)}>` : stripHeaderInjection(cfg.fromEmail);
  const cleanTo = stripHeaderInjection(input.to);
  const cleanCc = (input.cc ?? []).map(stripHeaderInjection).filter(Boolean);

  // 先在本地生成不可变 .eml 用于留痕哈希（剥离 Bcc）
  const eml = await composeEmlBuffer({ ...input, from: fromAddress, to: cleanTo, cc: cleanCc }, { stripBccHeader: true });

  const transporter = injectedTransporter ?? createSmtpTransporter(cfg);
  try {
    const info = await transporter.sendMail({
      from: fromAddress,
      to: cleanTo,
      cc: cleanCc.length > 0 ? cleanCc : undefined,
      replyTo: input.replyTo ? stripHeaderInjection(input.replyTo) : undefined,
      subject: stripHeaderInjection(input.subject),
      text: input.text,
      envelope: {
        from: stripHeaderInjection(cfg.fromEmail),
        to: [cleanTo, ...cleanCc],
      },
      headers: {
        'X-Game-IP-Complaint-No': stripHeaderInjection(input.complaintNo),
        'X-Game-IP-Snapshot-Version': String(input.snapshotVersion),
      },
      attachments: input.attachments.map((a) => ({
        filename: sanitizeFilename(a.filename),
        content: a.content,
        contentType: a.contentType,
      })),
    });

    return {
      status: 'SUCCEEDED',
      effectiveTo: cleanTo,
      effectiveCc: cleanCc,
      messageId: info.messageId || eml.messageId,
      smtpResponse: info.response || '250 OK',
      errorMessage: '',
      emlSha256: eml.sha256,
    };
  } catch (err: unknown) {
    const e = err as { code?: string; responseCode?: number; message?: string; command?: string };
    const msg = e?.message || String(err);

    // 明确属于 SMTP 提交阶段后的连接中断/超时：无法确认对端是否已接收，必须标记 UNCERTAIN 防止重复发函！
    const uncertainCodes = new Set(['ETIMEDOUT', 'ECONNRESET', 'EPIPE', 'ESOCKET', 'ECONNECTION']);
    const afterDataPhase =
      e?.command === 'DATA' ||
      uncertainCodes.has(String(e?.code || '').toUpperCase()) ||
      /timeout|reset|closed|socket|disconnect/i.test(msg);

    const definiteReject = typeof e?.responseCode === 'number' && e.responseCode >= 400 && e.responseCode < 600;

    return {
      status: !definiteReject && afterDataPhase ? 'UNCERTAIN' : 'FAILED',
      effectiveTo: cleanTo,
      effectiveCc: cleanCc,
      messageId: eml.messageId,
      smtpResponse: '',
      errorMessage: msg,
      emlSha256: eml.sha256,
    };
  } finally {
    if (!injectedTransporter && typeof transporter.close === 'function') {
      transporter.close();
    }
  }
}
